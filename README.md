# Restaurant OS

Public restaurant website + staff Android app on one shared backend.

> **Current phase: UI.** The website and the staff app both run on built-in demo data, so no database or API is
> needed to try them. The API in `apps/api` is written but parked until the UI is signed off.

| Package | What |
|---|---|
| `apps/web` | Next.js 16 customer website (menu, live table reservations, confirmation, contact) |
| `apps/api` | Express 5 + MongoDB (Atlas) REST API, Socket.IO real-time, auth & roles |
| `apps/staff` | **Ember OS** staff app — Expo / React Native (Android), futuristic dark UI, role-aware |
| `packages/shared` | Roles/permissions, status machines, money maths, Zod schemas, API types, demo data |

Architecture, data model, API list and roadmap: [`myDocs/restaurant-os-architecture-2026-11-25.md`](myDocs/restaurant-os-architecture-2026-11-25.md).

## Try the UI (no backend needed)

```bash
npm install
npm run dev:web       # website  → http://localhost:3000   (DATA_SOURCE=mock by default)
npm run dev:staff     # staff app in the browser → http://localhost:8081
```
Staff app: sign in with a staff mobile number and a 6-digit OTP. Tap a demo number to fill it; until SMS is connected the code is shown on screen. Each role sees its own tabs.
On an Android phone: install **Expo Go**, run `npx expo start` in `apps/staff`, scan the QR code.
An installable APK (`eas build -p android` or Android Studio) comes after UI sign-off.

## Run with the real API

Requirements: Node 20+, a MongoDB **Atlas** cluster (transactions need a replica set).

```bash
npm install

# API
cp apps/api/.env.example apps/api/.env     # fill MONGODB_URI, JWT_ACCESS_SECRET, SEED_ADMIN_*
npm run seed                               # demo restaurant, 16 tables, menu, first admin
npm run dev:api                            # http://localhost:4000  (GET /health)

# Website
cp apps/web/.env.example apps/web/.env.local     # set DATA_SOURCE=api
npm run dev:web                            # http://localhost:3000
```

## Tests

```bash
npm test                                   # unit tests (rules, slots, totals, permissions)
MONGODB_URI_TEST="mongodb+srv://…" npm test -w @restaurant-os/api
# + integration: 20 concurrent bookings of one table → exactly 1 succeeds, auth/roles,
#   refresh-token rotation, full order → kitchen → bill → payment → table flow, token uniqueness
```
The integration suite creates a throw-away database on the cluster and drops it afterwards.

## Deploy

- **API**: any Node host (Railway, Render, Fly, ECS). `npm run build -w @restaurant-os/api && npm start -w @restaurant-os/api`. Set env vars from `.env.example`; `GET /health` for probes. Behind a load balancer set `TRUST_PROXY`; with >1 instance add the Socket.IO Redis adapter.
- **Website**: Vercel or any Node host. Set `API_ORIGIN`, `NEXT_PUBLIC_RESTAURANT_SLUG`, `NEXT_PUBLIC_SITE_URL`.
- **Database**: MongoDB Atlas with continuous backups / point-in-time restore enabled; a dedicated DB user per environment with least privilege.
