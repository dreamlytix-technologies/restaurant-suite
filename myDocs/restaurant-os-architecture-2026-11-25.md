# Restaurant OS — Architecture & Design (2026-11-25)

One backend, one database, two clients: the **public website** (customers) and the **staff Android app** (internal only).
Stack chosen for this build: **Next.js 16 + TypeScript** (website), **Node.js 20+ / Express 5 + TypeScript** (API),
**MongoDB Atlas + Mongoose** (database), **Socket.IO** (real-time). Android: **Expo / React Native** ("Ember OS", chosen by the user on 2026-11-25; was Kotlin + Compose).

---

## 1. System architecture

```
          Customers                                   Restaurant staff
              │                                              │
              ▼                                              ▼
   ┌──────────────────────┐                     ┌─────────────────────────┐
   │  Public website      │                     │  Staff Android app      │
   │  Next.js (SSR/ISR)   │                     │  Expo / React Native    │
   │  /, /menu, /reserve  │                     │  login · floor · orders │
   └──────────┬───────────┘                     │  kitchen · reservations │
              │ same-origin /api/v1/public/*    └──────┬───────────┬──────┘
              │ (Next rewrite → API, public only)      │ HTTPS     │ WSS
              ▼                                        ▼ Bearer JWT│ (JWT in handshake)
   ┌─────────────────────────────────────────────────────────────────────────┐
   │                        Backend API  (Node + Express 5)                   │
   │  /api/v1/public/*   no auth, rate-limited, customer-safe fields only     │
   │  /api/v1/auth/*     login · refresh (rotating) · logout                  │
   │  /api/v1/*          staff only: requireAuth → requirePermission(role)    │
   │  services: reservations · tables · orders/tokens · billing · notify      │
   │  Socket.IO server ── rooms per restaurant / kitchen / floor / user       │
   └──────────────┬───────────────────────────────────────┬──────────────────┘
                  │ Mongoose (transactions)               │ e-mail / SMS / WhatsApp / FCM push
                  ▼                                       ▼
        ┌────────────────────┐                 ┌───────────────────────┐
        │  MongoDB Atlas     │                 │  SMTP · Twilio · FCM  │
        │  (replica set)     │                 │  (optional, via env)  │
        └────────────────────┘                 └───────────────────────┘
```

**Key decisions**

| Concern | Decision |
|---|---|
| Shared logic | `packages/shared` holds roles, permissions, status machines, money maths and Zod schemas. API, website (and the Android app's API contract) use the same rules. |
| Customers vs staff | Customers never receive tokens. The website only proxies `/api/v1/public/*`; every other route requires a staff JWT. |
| Double-booking | `table_slot_locks` collection, **unique index on (tableId, slotStart)**, 15-minute slots. Locks + reservation are written in one transaction, so of two overlapping requests exactly one can commit — across any number of API instances. |
| Real-time | Services emit Socket.IO events after each committed change (`table.updated`, `order.created`, `order.ready`, `reservation.created`, `dashboard.invalidate`…). Clients re-fetch on reconnect, so the DB stays the source of truth. Multi-instance: add `@socket.io/redis-adapter`. |
| Tokens / bill numbers | Atomic counters (`findOneAndUpdate` + `$inc`) plus a unique index on `(restaurantId, tokenNumber)`. |
| Duplicate orders | Device sends a `clientRequestId` (UUID) per "Send to kitchen"; unique partial index makes retries return the original order. |
| Multi-branch | Every document carries `restaurantId`; staff tenancy comes from the JWT, website tenancy from `NEXT_PUBLIC_RESTAURANT_SLUG`. |
| Money | Integer minor units (paise). Prices are always taken from the menu on the server. |

## 2. Data model (MongoDB collections)

```mermaid
erDiagram
  RESTAURANT ||--o{ USER : employs
  RESTAURANT ||--o{ TABLE : has
  RESTAURANT ||--o{ MENU_CATEGORY : has
  MENU_CATEGORY ||--o{ MENU_ITEM : contains
  RESTAURANT ||--o{ CUSTOMER : knows
  CUSTOMER ||--o{ RESERVATION : makes
  TABLE ||--o{ RESERVATION : "booked for"
  RESERVATION ||--o{ TABLE_SLOT_LOCK : holds
  TABLE ||--o{ TABLE_SLOT_LOCK : "locked by"
  TABLE ||--o| TABLE_SESSION : "current seating (embedded)"
  TABLE_SESSION ||--o{ ORDER : "orders placed"
  ORDER ||--|{ ORDER_ITEM : "line items (embedded)"
  ORDER }o--|| MENU_ITEM : "snapshot of"
  TABLE_SESSION ||--o| BILL : "settled by"
  BILL ||--o{ PAYMENT : "payments (embedded)"
  USER ||--o{ REFRESH_TOKEN : "sessions"
  USER ||--o{ AUDIT_LOG : "acts"
  RESTAURANT ||--o{ NOTIFICATION : sends
  RESTAURANT ||--o{ COUNTER : "token / bill sequences"
```

| Collection | Purpose | Important indexes / constraints |
|---|---|---|
| `restaurants` | profile, hours, holidays, tax, booking rules | `slug` unique |
| `users` | staff accounts, role, bcrypt hash, lockout, `tokenVersion`, FCM tokens | `email` unique; `(restaurantId, role)` |
| `refreshtokens` | hashed rotating refresh tokens grouped by `family` | `tokenHash` unique; TTL on `expiresAt` |
| `tables` | number, capacity/minCapacity, zone, floor position, live `status`, embedded `session` | `(restaurantId, number)` unique |
| `customers` | guests keyed by phone, visit / no-show counts | `(restaurantId, phone)` unique |
| `reservations` | code `RSV-XXXXXX`, guest, date/time (restaurant tz) + UTC `startAt/endAt`, status history | `(restaurantId, code)` unique; `(restaurantId, date, status)`; `(restaurantId, startAt)` |
| `tableslotlocks` | one row per held 15-min slot | **`(tableId, slotStart)` unique**; TTL 48h after slot |
| `menucategories`, `menuitems` | menu, prices (paise), veg flag, spice, availability, add-ons | `(restaurantId, name)` unique |
| `orders` | token, table + session, item snapshots, totals, status history | `(restaurantId, tokenNumber)` unique; `(restaurantId, clientRequestId)` unique partial |
| `bills` | bill number, orders, totals, embedded payments (method, amount, ref) | `(restaurantId, billNumber)` unique; one *unpaid* bill per session (unique partial) |
| `counters` | atomic sequences `token:<rid>`, `bill:<rid>` | `_id` |
| `notifications` | every customer/staff message and its delivery status | `(restaurantId, audience, createdAt)` |
| `auditlogs` | who did what, when, from which IP | `(restaurantId, at)`; `(entity, entityId)` |
| `contactmessages` | website contact form | — |

The spec's separate `Roles`, `OrderTokens` and `Payments` tables are folded in the Mongo way: roles are an enum + permission map in code,
the token is a uniquely-indexed field on the order, and payments are embedded in the bill they settle.

### Status machines (enforced server-side, shared with clients)

```
Table:        available → occupied → bill_pending → cleaning → available
              (available ↔ maintenance; bill_pending → occupied re-opens for more items)
              "reserved" is DERIVED: available + a booking starting within holdWindow (45 min)
Reservation:  pending → confirmed → arrived → seated → completed
              (pending|confirmed|arrived → cancelled, confirmed|arrived → no_show)
Order:        new → accepted → preparing → ready → served → completed
              (new|accepted|preparing → cancelled; completed only via payment)
```
Every transition is applied with a conditional update (`{ _id, status: <from> }`), so two people tapping at once cannot both win.

## 3. Roles & permissions

| Permission | Admin | Manager | Reception | Waiter | Kitchen |
|---|:-:|:-:|:-:|:-:|:-:|
| Dashboard | ✓ | ✓ | ✓ | ✓ | — |
| Restaurant settings (edit) | ✓ | ✓ | — | — | — |
| Tables: view / seat / status | ✓ | ✓ | ✓ | ✓ | — |
| Tables: add / edit / deactivate | ✓ | ✓ | — | — | — |
| Reservations: view | ✓ | ✓ | ✓ | ✓ | — |
| Reservations: create / arrive / seat / cancel | ✓ | ✓ | ✓ | — | — |
| Menu: edit | ✓ | ✓ | — | — | — |
| Menu: mark sold-out | ✓ | ✓ | — | — | ✓ |
| Orders: create, cancel *new* | ✓ | ✓ | ✓ | ✓ | — |
| Orders: mark served | ✓ | ✓ | — | ✓ | — |
| Orders: discount, cancel after accept | ✓ | ✓ | — | — | — |
| Kitchen: accept / preparing / ready | ✓ | ✓ | — | — | ✓ |
| Billing: generate bill, take payment | ✓ | ✓ | ✓ | view | — |
| Staff: manage | all roles | reception/waiter/kitchen | — | — | — |
| Reports, audit log | ✓ | ✓ | — | — | — |

## 4. Website sitemap

```
/                      Home — hero, story, signature dishes, reserve CTA, hours & map
/menu                  Menu — sticky category nav, veg-only filter, prices, sold-out state
/reserve               Reservation wizard — date → party size → live times → table → details → confirm
/reservation/[code]    Confirmation / manage — status, details, add to calendar, self-cancel (phone check)
/contact               Phone, email, WhatsApp, address & hours, message form
/sitemap.xml /robots.txt, schema.org Restaurant JSON-LD on every page
```

## 5. Android app screens (wireframes awaiting approval — see chat)

1. Sign in (email + password, device name) · forced password change on first login
2. Live dashboard (tiles: tables by status, orders, tokens, today's reservations, sales)
3. Floor plan (zones, colour-coded tables, tap for details; filter by status)
4. Table detail sheet (guest, reservation, orders + tokens, running total, time seated, waiter; actions: seat, add order, bill, mark clean)
5. New order (menu search + categories, quantity steppers, notes/add-ons, live totals, Send to kitchen)
6. Order / token list (filter by status, swipe to mark served)
7. Kitchen display (token tickets in columns New / Preparing / Ready, big tap targets, timers)
8. Reservations (Today / Upcoming / Past, search, status filter; Arrived → assign table)
9. Bill & payment (itemised bill, cash/card/UPI, amount, change, close table)
10. Notifications inbox
11. Admin: restaurant profile & hours, tables, menu, staff (role-gated)
12. Reports (Phase 6)

## 6. API structure (`/api/v1`)

| Area | Endpoints |
|---|---|
| Public (website) | `GET /public/restaurants/:slug` · `GET …/menu` · `GET …/availability?date&guests` · `POST …/reservations` · `GET …/reservations/:code` · `POST …/reservations/:code/cancel` · `POST …/contact` |
| Auth | `POST /auth/login` · `POST /auth/refresh` · `POST /auth/logout` · `GET /auth/me` · `POST /auth/change-password` · `POST /auth/push-token` |
| Restaurant | `GET /restaurant` · `PATCH /restaurant` |
| Tables | `GET /tables` (live floor) · `GET /tables/:id` · `POST /tables` · `PATCH /tables/:id` · `DELETE /tables/:id` (deactivate) · `PATCH /tables/:id/status` · `POST /tables/:id/seat` · `POST /tables/:id/bill` |
| Reservations | `GET /reservations?scope=today|upcoming|past&date&status&q` · `GET /reservations/availability` · `GET /reservations/:id` · `POST /reservations` · `PATCH /reservations/:id` (status/notes) · `POST /reservations/:id/seat` · `DELETE /reservations/:id` (cancel) |
| Menu | `GET /menu` · `POST /menu/categories` · `PATCH /menu/categories/:id` · `POST /menu/items` · `PATCH /menu/items/:id` · `PATCH /menu/items/:id/availability` · `DELETE /menu/items/:id` |
| Orders & kitchen | `POST /orders` · `GET /orders` · `GET /orders/:id` · `PATCH /orders/:id/status` · `GET /kitchen/orders` |
| Billing | `GET /bills` · `GET /bills/:id` · `POST /bills/:id/pay` |
| Staff | `GET /staff` · `POST /staff` · `PATCH /staff/:id` · `POST /staff/:id/reset-password` |
| Dashboard / audit | `GET /dashboard/summary` · `GET /audit-logs` |
| Health | `GET /health` |

Errors are always `{ "error": { "code", "message", "details?" } }` — e.g. `409 SLOT_UNAVAILABLE`, `409 INVALID_TRANSITION`, `403 FORBIDDEN`.

**Realtime (Socket.IO, JWT in `auth.token`)** — rooms `r:<rid>`, `r:<rid>:kitchen`, `r:<rid>:floor`, `u:<uid>`; events
`table.updated`, `reservation.created`, `reservation.updated`, `order.created`, `order.updated`, `order.ready`, `bill.updated`, `dashboard.invalidate`, `notification`.

## 7. Project structure

```
restaurant-os/
├─ package.json                 npm workspaces
├─ packages/shared/src/         constants (roles, permissions, state machines) · money · zod schemas · wire types
├─ apps/api/
│  ├─ src/config/env.ts         validated environment (fails fast with a readable list)
│  ├─ src/db/connect.ts
│  ├─ src/models/index.ts       all Mongoose schemas + indexes
│  ├─ src/middleware/           auth (JWT + revocation check), rate limits, error handler
│  ├─ src/services/             reservations · tables · orders+billing · auth · notifications · audit · counters
│  ├─ src/modules/*.routes.ts   HTTP layer (validation → service → response)
│  ├─ src/realtime/io.ts        Socket.IO server + rooms
│  ├─ src/scripts/seed*.ts      idempotent demo data + first admin (from env)
│  └─ test/                     unit tests + Atlas integration tests (concurrency, auth, full order flow)
├─ apps/web/
│  ├─ app/                      /, /menu, /reserve, /reservation/[code], /contact, sitemap, robots
│  ├─ components/               Header, Footer, DishCard, MenuBrowser, ReservationWizard, CancelReservation, ContactForm
│  └─ lib/                      api client, formatting
└─ apps/staff/                  Ember OS · Expo SDK 58 · expo-router · React Native · (API phase: fetch + Socket.IO client)
```

## 8. Main flows

**Website booking** — pick date (closed days greyed) → guests → `GET availability` (only slots whose every 15-min lock is free for at least one fitting table) → optional table → details → `POST reservations` → transaction inserts locks + reservation → confirmation page `RSV-XXXXXX` → staff get `reservation.created` + in-app notification; guest gets e-mail/SMS/WhatsApp if configured.
On a lost race the API returns `409 SLOT_UNAVAILABLE`; the wizard reloads availability and asks for another time.

**Service** — guest arrives → reception marks *Arrived* → *Seat* (same or another free table; locks move) → table *occupied* → waiter adds items → `POST /orders` → **Token #1048** → kitchen screen gets `order.created` → Accepted → Preparing → Ready (`order.ready` pings the waiter) → Served → `POST /tables/:id/bill` (refused while anything is still in the kitchen) → table *bill pending* → `POST /bills/:id/pay` (one transaction: bill paid, orders completed, reservation completed, table *cleaning*, locks released) → staff mark *available*.

**Walk-in** — adding an order to a free table seats it automatically; its hold is cut short before the next booking on that table.

## 9. Technology choices

| Choice | Why |
|---|---|
| Next.js 16 (App Router, ISR) | SEO, fast first paint, server-rendered menu cached for 30–60 s, React for the interactive wizard. |
| Tailwind CSS 4 | Design tokens in one `@theme`, small CSS, consistent spacing. |
| Express 5 + TypeScript | Mature, async error handling built in, easy to deploy anywhere. |
| MongoDB Atlas + Mongoose | Requested; replica set gives multi-document transactions; unique indexes enforce the booking and token guarantees. |
| Zod (shared) | One validation definition for browser, server and API contract. |
| Socket.IO | Rooms, auto-reconnect and fallbacks; Android client available. |
| JWT (15 min) + rotating refresh tokens | Stateless access, revocable sessions, theft detection by refresh-token reuse. |
| bcrypt (cost 12) | Proven password hashing without native build steps. |
| Expo / React Native (chosen) | Shares TypeScript roles, status machines and money maths with the API and website; previewable in a browser; APK via EAS or Android Studio. (Kotlin + Compose was the earlier proposal.) |

## 10. Roadmap

| Phase | Scope | Status |
|---|---|---|
| 1 Foundation | monorepo, shared rules, models, auth, RBAC, restaurant config, tables, audit, realtime | **built** |
| 2 Website | home, menu, reservation wizard, confirmation & self-cancel, contact, SEO | **built** (verified against a UI mock; needs Atlas URI for live run) |
| 3 Android | login, dashboard, floor, reservations, orders | **waiting for wireframe approval** |
| 4 Kitchen | KDS screen in app (API already built: tokens, kitchen queue, status flow) | API built |
| 5 Billing | bill + payment screens (API built) | API built |
| 6 Analytics | reports API (revenue by day/week/month, top items, peak hours, utilisation, no-shows) + charts | to do |
| 7 Production | CI, staging, monitoring (health + logs), Atlas backups, load test, pen-test checklist | to do |

## Security checklist (implemented)

- bcrypt hashing, password policy, account lockout after 5 failures, timing-safe unknown-user path
- 15-min access JWT (HS256, issuer/audience pinned) + rotating refresh tokens stored as SHA-256 hashes; reuse revokes the family
- Disabled users / password resets take effect within 30 s (per-request `tokenVersion` check, cached)
- Role-based permissions on every staff route; tenancy from the token, never from the request
- Zod validation on every input; unknown fields stripped; body size limit 100 kB
- Rate limits: global, login, public booking/contact; honeypot fields on public forms
- Helmet headers on the API; CSP-adjacent headers, HSTS and `X-Frame-Options: DENY` on the website
- Generic 500s (no stack traces); structured logs with secrets redacted
- Audit log for logins, reservations, orders, discounts, bills, staff and menu changes
- All secrets via environment variables (`.env.example` files, nothing hard-coded; seed admin from env)
