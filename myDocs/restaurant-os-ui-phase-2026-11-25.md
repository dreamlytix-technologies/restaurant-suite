# Restaurant OS — UI phase (2026-11-25)

## Request
> "do not implement the api now, first complete the ui for website and android then we will work on api side
> and android app should be more cool and modern and futuristic"

Android stack chosen by the user: **Expo / React Native** (TypeScript, previewable in the browser now; no Android SDK on this PC).

## What changed

### Website (`apps/web`) — runs with no backend
- `DATA_SOURCE=mock` (the default) serves everything from an in-memory demo store; `DATA_SOURCE=api` proxies to `API_ORIGIN`.
- `lib/mock/store.ts` — same contract and rules as the real public API: opening hours, holidays, lead time, 15-minute
  slot holds, **no double-booking**, duplicate-booking check, phone-verified cancel, contact form validation, and the
  same `{ error: { code, message, details } }` error shape.
- `app/api/v1/public/restaurants/[slug]/[[...path]]/route.ts` — the browser's same-origin API (mock or proxy). Replaces
  the old `next.config.ts` rewrite. Staff endpoints are still never reachable through the website.
- `lib/data.ts` — server-side page loaders (mock store directly, or the API with revalidation). `lib/api.ts` is now
  browser-only.
- Demo JSON moved to `packages/shared/src/mock/` (exported as `@restaurant-os/shared/mock/*.json`) so the website and the
  staff app use identical data.

### Staff app — "Ember OS" (`apps/staff`, new)
Expo SDK 58, React Native 0.88, expo-router 58, React 19.3.1 (one copy shared with the website).

**Look:** deep-space background with a faint HUD grid and nebula glows, frosted-glass cards with neon edge lights,
cyan→violet gradient actions, mono numerals (JetBrains Mono) with Space Grotesk text, `// SECTION` HUD labels,
glowing status pills, a floating glass tab bar with live badges, animated LIVE beacons, progress rings and charts.

| Screen | What it does |
|---|---|
| Login | Mobile number → 6-digit OTP (demo: tap a demo number; the code is shown on screen until SMS is connected) |
| Pulse (dashboard) | Occupancy ring, revenue / covers / kitchen queue / open checks, 7-day trend, up-next bookings, live tickets, alerts |
| Floor | Live table grid by zone and status (free / reserved / dining / bill due / cleaning / offline), seat dots, timers |
| Table | Status ring, seat guests (or seat a booking), new order, request bill, cleaning, offline |
| New order | Menu search, categories, veg filter, cart steppers, kitchen note, GST totals, send to kitchen → token |
| Order | Giant token, status timeline with timestamps, next-step action per role, void |
| Orders | Open / ready / closed tickets with one-tap next step |
| Kitchen (KDS) | Three lanes (incoming / on the fire / at the pass), age-coloured timers, allergy flags, bump buttons |
| Tokens | Guest-facing "ready / preparing" board for a TV |
| Bookings | 7-day strip, timeline, arrive / seat / no-show / cancel, new phone booking with double-booking guard |
| Bill | Receipt, discounts (managers), GST, UPI / card / cash, collect payment → table to cleaning |
| Reports | Revenue & covers by day, covers by hour, top dishes, payment mix, booking sources |
| Team | Staff list, activate / deactivate (respecting who may manage whom), access per role |
| Menu | Availability (86) toggles with photos |
| More | Profile, modules allowed for the role, system status, reset demo, sign out |

**Roles** (from `@restaurant-os/shared/constants`): every action checks the same permission and status-machine rules
the API will enforce. Tabs per role — admin/manager: Pulse, Floor, Orders, Kitchen, More · reception: Pulse, Floor,
Bookings, Orders, More · waiter: Pulse, Floor, Orders, Bookings, More · kitchen: Kitchen, Orders, More.

## Verification
| Check | Result |
|---|---|
| `tsc --noEmit` — web, staff | clean |
| `npm test -w @restaurant-os/shared` | 8/8 passed |
| Website in browser, no API running | home, menu, reserve → `RSV-…` confirmation, booking same table twice → 409, wrong-phone cancel → 404, right phone → cancelled, contact, sitemap; no server errors |
| Staff app in browser (375 px and 1280 px) | full loop as manager: seat T08 → order #1009 → accept → cook → ready → served → bill (10% off: ₹715 − ₹71.50 + 5% GST = ₹675.68) → paid via UPI → table to cleaning, Pulse revenue updated |
| Roles | waiter: correct tabs, can view a bill but not collect; kitchen: lands on KDS, 3 tabs, can mark dishes sold out |
| Double-booking guard (staff) | booking T03 at 8:30 PM when it's held at 8:00 PM → refused with the clashing guest's name |
| Console / bundler | no errors |

Bugs found and fixed while checking: inactive tabs showing through each other (transparent scenes), a bottom sheet left
on screen after navigating (react-native-web modal close animation), reservation dates around midnight, missing bill
for the "bill due" table, report day labels not ending on today, staff seat/no-show actions offered for future days.

## How to try it
```bash
npm install
npm run dev:web      # website, demo data
npm run dev:staff    # staff app in the browser
```
On a phone: Expo Go → `npx expo start` in `apps/staff` → scan the QR code.

## Wireframes
`myDocs/android-wireframes-2026-11-25.html` — low-fidelity wireframes of all 16 staff-app screens (login, Pulse, floor,
table, new order, order, orders, KDS, bookings, new-booking sheet, bill, more, reports, team, menu, token board), with
numbered notes, a navigation map and the tabs-by-role table. Open it in any browser. Colourful Ember OS neon style (the user preferred it over a
minimal version), plus a "Light mode" section showing six screens in the light palette.

## Update — dark and light themes (2026-11-25)
Request: "compare to now previous one is better and i want dark and light both in the application".

- Wireframes: restored the colourful version and added light-mode screens (login, Pulse, floor, KDS, bill, more).
- Staff app now has **Dark** and **Light** themes plus **System** (follows the phone). Dark stays the default.
  - Switch: sun/moon button on the login screen and the More header; More → Appearance has System / Dark / Light.
  - Web keeps the choice in localStorage (`ember-os:theme`); on a phone it lasts for the session until storage
    arrives with the API phase.
- How it works (`src/theme.ts`): one `C` palette object swapped in place by `applyTheme()`; status/role colour
  tables (`TABLE_META`, `ORDER_META`, `RES_META`, `GRAD`, `ROLE_COLOR`) are rebuilt on each switch; module-level
  style sheets use `themed(() => ({…}))` so they rebuild too. New tokens: `soft`, `track`, `surface`, `bar`,
  `scrim`, `shadow`, `onAccent`, `glowK` (glows are softer in light mode). The theme lives in the store
  provider, so every screen re-renders on a switch without losing navigation.
- Verified in the browser at 375 px: login, Pulse, floor, kitchen, more and the new-booking sheet in light; live switch
  back to dark from More keeps you on the same screen; choice survives a reload. `tsc --noEmit` clean.

## Update — OTP login replaces the PIN (2026-11-25)
Request: "i dont want pin login , i want otp login".

- Staff sign in with the **mobile number on their profile**, then a **6-digit OTP**. The PIN pad is gone.
- Each staff member now has `phone` (E.164) in `src/data/types.ts` / `seed.ts` (demo numbers +91 98300 10001–10007).
- Store actions (`src/data/store.tsx`), same rules the API will enforce:
  - `sendOtp(phone)` — valid Indian mobile only; unknown number → "No staff account uses this number."; switched-off
    account → refused; one code per 30 s (resend cooldown); code valid 5 minutes.
  - `verifyOtp(phone, code)` — 5 wrong tries then a new code is needed; expired codes refused; success signs in and
    kitchen staff land on the KDS.
  - Until SMS is connected, `sendOtp` returns `demoCode` and the screen shows it in an amber "Demo" banner. The API
    must never return the code; it will send it by SMS and store only a hash.
- Login screen (`app/login.tsx`): +91 number field with live validation, "Send OTP", demo-number list (tap to fill),
  then six code boxes (paste and SMS autofill via `textContentType="oneTimeCode"` / `autoComplete="sms-otp"`),
  auto-verify on the 6th digit, resend countdown, expiry, "Change number".
- Wireframes: login replaced by "mobile number" and "OTP code" screens, in dark and light.
- Verified in the browser at 375 px: unknown number refused, Kabir's number → code screen, wrong code → "Wrong code.
  4 tries left.", correct code → signed in on Pulse. `tsc --noEmit` clean.
- API phase needs an SMS provider (e.g. MSG91 / Twilio) and its keys in env vars.

## Not done yet / next
1. **UI sign-off** from the user on both apps.
2. **API phase**: Atlas connection string (`MONGODB_URI`), then swap the demo stores for the REST API + Socket.IO
   (actions already have the API's shapes and rules).
3. **Android build**: `eas build -p android` (Expo account) or install Android Studio for a local APK.
4. `npm audit` reports 9 advisories in the dependency tree (dev tooling); review before release.
5. Real UPI QR (the bill shows a decorative placeholder) and receipt printing.

## Update — website: About page, minimal booking, 3-day window, light/dark
> "In website i want more info like about section and Reservations make it more minimal show the monthly calendar but user can book only 3 days … change the calendar fonts" · "i want dark and light option in website as well"

- **About page** (`apps/web/app/about/page.tsx`, linked in the header, the sitemap and the homepage story section): story and head chef,
  key numbers, a timeline, how we cook, and "Good to know" (dress code, children, dietary needs, parking, accessibility, groups).
  The chef name, dates and numbers are placeholder copy for the demo restaurant: replace with the real details.
- **Booking page made minimal** (`components/ReservationWizard.tsx`): monthly calendar card plus guests on the left; times, a small
  "Seating" dropdown, details fields (placeholders, no labels shown) and a one-line summary with the confirm button on the right.
  The numbered steps, the big summary card and the date picker are gone.
- **Booking window: today + the next 3 days.** The calendar shows the whole month (Monday-first, with month arrows when the window
  crosses into the next month); only those days are clickable, closed days in the window are struck through, today has a dot.
  `maxAdvanceDays` is now **3** in the mock data, the API seed, the Mongo default and the settings fallback. The server refuses
  anything later: "You can book today or up to 3 days ahead." (checked: a POST for 30 Nov → 409).
- **Calendar font:** Jost (geometric) via `next/font`, exposed as the `font-cal` utility; also used for times, guests and the summary.
- **Light and dark theme:** sun/moon button in the header (desktop and mobile). Light palette overrides the same colour tokens on
  `html[data-theme='light']`; the photo hero, the header over it and the dark promo card stay dark (`.theme-dark`). The first visit
  follows the device setting; the choice is saved in localStorage (`saffron-ember:theme`) and applied before the page draws
  (`lib/theme.ts`, `next/script` beforeInteractive). The map loses its dark filter in light mode.
- **Staff app:** switched-off accounts (Rohit Bose) no longer appear in the sign-in "Demo numbers" list.

Checked in the browser: calendar enables only 25–28 Nov, availability for 29 Nov is refused, light/dark on Reserve, Home and About,
choice survives a reload, mobile layout. `tsc --noEmit` clean for web, API and staff.

## Update 2026-11-26 — website: Visit & Contact merged, contact form removed

- Header nav: "Visit" (`/#visit`) and "Contact" (`/contact`) merged into one item, **Visit & Contact** → `/contact`.
- `apps/web/app/contact/page.tsx` rewritten: open-now status, three tap cards (Call, WhatsApp, Email), address + "Get directions" + opening hours, embedded map, and a "Reserve a table" strip.
- Contact form removed from the site: `components/ContactForm.tsx` deleted. The contact endpoint in the mock store / API is left in place in case the form returns later.
- Homepage "Hours & location" section gained an "All contact details" button linking to `/contact`.
- Fixed mobile overflow of the contact cards (long email now truncates).
- Checked: desktop and 375px mobile, no console errors, `tsc --noEmit` clean.

## Update 2026-11-26 — website: menu grid 4 per row

- `apps/web/components/MenuBrowser.tsx`: dish grid is now 1 column on phones, 2 on tablets, **4 on screens ≥1024px** (was 3); gap tightened from 24px to 20px. Checked at 1280px: cards ~285px wide, names, prices and descriptions fit.

## Update 2026-11-26 — website: booking hint removed

- Reserve page: removed the "Book today or up to 3 days ahead." line under the calendar (`ReservationWizard.tsx`). The 3-day limit still applies — only those days are clickable, and the server still refuses later dates.

## Update 2026-11-26 — website: smaller form inputs

- `.field` in `apps/web/app/globals.css` made more compact: height ~50px → ~42px, padding 12/16px → 8/14px, radius 14 → 12px, text 16px → 14px on screens ≥640px. Phones keep 16px text so iOS Safari doesn't zoom in when a box is tapped.
- Affects the Book a table details (name, mobile, email, special requests) and the cancel-booking phone box.

## Update 2026-11-26 — website: smaller time-slot buttons

- `ReservationWizard.tsx` time pills: height 44px → 36px, text 14px → 13px, gap 8px → 6px, and 5 per row on screens ≥640px (4 on phones; was 4 / 3). Loading placeholders match. Measured at desktop: ~92×36px each.

## Update 2026-11-26 — staff: Meera Das (waiter) removed

- Removed from `apps/staff/src/data/seed.ts` (demo staff, id `s5`) and `apps/api/src/scripts/seed-data.ts` (database seed, +919830010005).
- Her three demo tables (2, 5 and 10 in the seed list) are now served by Arjun Sen, the only remaining waiter.
- The old wireframe file (`android-wireframes-2026-11-25.html`) still shows her; it is a past design mock, left as is.
- If the API was already seeded into Atlas before this change, her record would still be there — it hasn't been seeded yet (MONGODB_URI empty), so nothing to clean up.
- Checked: staff sign-in list shows Aditi, Kabir, Nisha, Arjun, Chef Imran; `tsc --noEmit` clean for staff and API.
