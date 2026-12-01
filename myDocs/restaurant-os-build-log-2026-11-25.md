# Restaurant OS — build log (2026-11-24 → 2026-11-25)

## Request
Restaurant management system: public website with table reservations + internal staff Android app on one backend.
Stack requested: **Next.js, Node, MongoDB**. Build website + backend now; **Android only after wireframe approval**.

## What was built
- `restaurant-os/` npm-workspaces monorepo (`packages/shared`, `apps/api`, `apps/web`).
- **Backend API** (`apps/api`): Express 5 + Mongoose, 14 collections, staff auth (JWT + rotating refresh tokens, lockout, revocation),
  role permissions, restaurant config, tables (live floor, seating, status machine), reservations (availability, slot-lock
  double-booking guard, staff bookings, arrive/seat/cancel/no-show), menu CRUD, orders with unique tokens + idempotency,
  kitchen queue, billing + payments, dashboard summary, audit log, notifications (e-mail via SMTP, SMS/WhatsApp via Twilio,
  in-app via Socket.IO; all optional), idempotent seed.
- **Website** (`apps/web`): Home, Menu (sticky categories, veg filter), Reserve wizard (live slots, table choice, validation,
  conflict recovery), Confirmation/manage page (calendar link, self-cancel with phone check), Contact (form + map), SEO
  (metadata, JSON-LD, sitemap, robots), security headers. Only `/api/v1/public/*` is proxied to the API.
- **Docs**: `myDocs/restaurant-os-architecture-2026-11-25.md` (all 10 requested design items), `README.md`.
- **Android wireframes**: shown in chat for approval (not built).

## Commands run & results
| Command | Result |
|---|---|
| `npm install` (root) | OK |
| `npm run typecheck -w @restaurant-os/shared` / `-w @restaurant-os/api` / `apps/web: tsc --noEmit` | all clean |
| `npm test -w @restaurant-os/shared` | 8/8 passed |
| `npm test -w @restaurant-os/api` | 7/7 unit passed; 9 integration tests **skipped** (no `MONGODB_URI_TEST` yet) |
| `npx tsup` (API build) | OK |
| `node dist/index.js` without env | exits with a readable list of missing variables (expected) |

## UI verification
No Atlas URI is configured for this project yet, and local MongoDB is not used in this workspace. The website was
therefore checked in the browser against a **temporary mock of the public API** (scratchpad only, no database), which
reused the real seed data and booking-rule code:
- home, menu, reserve, confirmation, cancel, contact render; no server errors
- validation errors + focus, booking → `RSV-…` confirmation, wrong-phone cancel rejected, correct-phone cancel works
- mobile 375 px: fixed a horizontal-overflow bug (grid/fieldset `min-w-0`); all pages now fit
- stock photos audited on a contact sheet; seed menu remapped so every photo shows the dish it names

Dev launch configs added to `my-workspace/.claude/launch.json`: `restaurant-web` (port 3106), `restaurant-api` (port 4000).

## Update — UI phase
Per the user, API work is paused until the UI is complete. Website now runs on built-in demo data and the staff app
(**Ember OS**, Expo / React Native) is built with a futuristic UI. Details: [restaurant-os-ui-phase-2026-11-25.md](restaurant-os-ui-phase-2026-11-25.md).

## Pending
0. **UI sign-off** on the website and the Ember OS staff app.
1. **Atlas connection string** for `apps/api/.env` (`MONGODB_URI`, optionally `MONGODB_URI_TEST`), plus `JWT_ACCESS_SECRET`
   and `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` → then `npm run seed`, run the integration tests (incl. the
   20-way concurrent booking test) and re-check the website against the real API.
2. Android: Expo / React Native chosen; APK via EAS or Android Studio after sign-off.
3. Phase 6 reports API + charts; Phase 7 CI, monitoring, backups.

## 2026-12-01 — code pushed to GitHub

- Repo: https://github.com/dreamlytix-technologies/restaurant-suite (branch `main`).
- Commit `95898ef` "Add restaurant suite: website, staff app, API and shared package" on top of GitHub's `a6792a5 Initial commit`. Kept GitHub's MIT `LICENSE`; the one-line README was replaced by the project README.
- 127 files. Not committed (ignored): `node_modules/`, `.next/`, `.expo/`, real `apps/api/.env` and `apps/web/.env.local`, native `android/`/`ios/` folders, APK/keystore files, `desktop.ini`.
- Checked before pushing: `.env.example` files hold placeholders only; no MongoDB passwords, API keys or tokens in the committed files.
- Added `.gitattributes` (LF line endings) and extended `.gitignore` for Expo, builds and OS files.
