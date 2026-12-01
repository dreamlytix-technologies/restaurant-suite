# Restaurant OS — API phase (2026-11-25)

## Request
> "Yes, start API phase" (after UI sign-off: colourful Ember OS, dark + light, OTP login)

## Status: in progress — waiting for the Atlas connection string
`apps/api/.env` exists (git-ignored) with a fresh `JWT_ACCESS_SECRET`, `CORS_ORIGINS=http://localhost:3106,http://localhost:8106`
and `SEED_DEMO_STAFF=1`. `MONGODB_URI` is blank until the user pastes their Atlas URI (never a local MongoDB).

Setup guide image: [api-env-setup-2026-11-25.png](api-env-setup-2026-11-25.png). It covers:
- **Required:** `MONGODB_URI` (Atlas user, network access, connection string with `/restaurant_os`).
- **Optional:** Twilio (real SMS OTP; required in production), SMTP (reservation e-mails),
  `SEED_ADMIN_*` (password admin), `MONGODB_URI_TEST` (wiped by tests).
- **Already set:** everything else.

## Done so far
### OTP sign-in (replaces password/PIN for staff)
- `POST /api/v1/auth/otp/request` `{ phone }` → `{ sentTo, name, expiresAt, resendAt, devCode? }`
  - unknown number → 404 `NO_ACCOUNT`; switched-off account → 403 `ACCOUNT_DISABLED`;
    second request within 30 s → 429 `OTP_COOLDOWN` (`details.retryAfter`).
  - code: 6 digits from `crypto.randomInt`, valid 5 min, stored only as an HMAC (keyed with the server secret);
    MongoDB TTL index deletes expired challenges.
  - SMS through Twilio (`TWILIO_*`). With no SMS provider: development returns `devCode` (the app shows it in the demo
    banner); **production refuses with 503 `SMS_UNAVAILABLE` and never returns the code**.
  - rate limit: 10 code requests / 15 min per IP.
- `POST /api/v1/auth/otp/verify` `{ phone, code, deviceName? }` → same session as before (access JWT + rotating refresh token).
  - 5 wrong tries → 429 `OTP_LOCKED`; wrong code → 400 `OTP_INVALID` with `details.triesLeft`; single use (atomic delete).
  - audited as `auth.login` / `auth.login_failed` with `method: 'otp'`.
- `users.phone` now has a unique (partial) index — one account per mobile number.
- Files: `apps/api/src/services/otp.ts`, `modules/auth.routes.ts`, `models/index.ts` (`OtpChallenge`),
  `middleware/rateLimit.ts` (`otpRequestLimiter`), `services/notifications.ts` (`sendSms`),
  `packages/shared/src/schemas.ts` (`otpRequestSchema`, `otpVerifySchema`).

### Bill-level discount (the staff app discounts the whole bill)
- `PATCH /api/v1/bills/:id/discount` `{ discount: { type: 'percent'|'amount', value } | null }` — permission `orders:discount`.
- Bill keeps `discountRule`; totals are recomputed from all order lines (discount, then 5% GST on the discounted amount),
  and re-generating the bill keeps the rule. Emits `bill:updated` + table update.

### Seed
- `npm run seed -w @restaurant-os/api` with `SEED_DEMO_STAFF=1` adds the demo team with the same numbers as the app
  (+91 98300 10001–10007; Rohit switched off). Their passwords are random and never shown. The password admin
  (`SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`) is now optional.

`tsc --noEmit` (api) clean.

## Next
1. User adds `MONGODB_URI` → run seed → start API → check `/health`, OTP request/verify, bill discount.
2. Website: `DATA_SOURCE=api`, `API_ORIGIN=http://localhost:4000`; re-test booking, double-booking 409, cancel.
3. Staff app: API client (tokens + refresh), load data from the API, actions become API calls, Socket.IO live updates;
   keep the demo store as `EXPO_PUBLIC_DATA_SOURCE=mock`.
4. Tests for OTP and bill discount; update README.
