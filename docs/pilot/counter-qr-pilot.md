# Counter QR pilot: working context

This fork runs a phone-ordering pilot for a small counter-service restaurant
in India (INR, tax-inclusive prices, GST off for now, UPI payments). Read
this before changing the customer QR, kiosk, pay-first or deploy setup.

## Deploy

- Render (free tier, Singapore), Docker: `orderrestro-backend` and
  `orderrestro-web`, both auto-deploy on every commit to `main`. Merging to
  `main` is a production deploy. Free services sleep after ~15 min idle, so
  the first request can take ~30 s.
- Database: Neon Postgres (the app role is not a superuser). The backend runs
  `prisma migrate deploy` on every boot, so a failing migration crash-loops
  the service. Avoid function-level `SET app.*` in migrations (Neon refuses
  it); use `set_config(...)`. Take a Neon backup branch before a risky
  migration.
- Public web URL: `https://orderrestro-web.onrender.com` (proxies `/api`).
  A custom domain behind a Cloudflare Tunnel is not working yet; the branch
  setting "QR code address" makes printed QRs use the Render URL meanwhile.
- Work on a feature branch, open a PR to `main`, merge when CI is green.
  CI's `dependency-review` job fails with "Forbidden" on this fork
  (dependency graph is off); that is not caused by code.

## Customer-facing flows built for the pilot

All guest phone ordering goes through the kiosk path, not the upstream
per-table `/order/<qrToken>` page.

- `/c/<kioskToken>`: phone ordering page (`components/kiosk/kiosk-app.tsx`
  with `variant="phone"`, UI in `components/kiosk/phone-ordering.tsx`).
  Food-delivery-app style in the app's own purple palette: search, sticky
  category chips with scroll-spy, floating bottom-right "Menu" category list,
  floating cart bar, cart page. Dine-in is the default service.
- `?table=<table qrToken>`: opened from Tables > Table cards. Shows a
  "Table N" badge; dine-in orders get `tableId` and notes
  "Table QR · Table N · Dine-in". Remembered in sessionStorage for the visit.
- Branch `qrOrderingMode` (SHOP / TABLE / BOTH, Settings > Customer kiosk and
  on Table cards): TABLE makes the shop QR show "scan the QR on your table"
  and the server refuses untabled phone orders.
- `/o/<statusToken>`: the guest's order status page. "Order more" links to
  `/c/<token>?add=<statusToken>`, which appends the new round to the same
  order while it is open, accepted-or-pending, not rejected and unpaid
  (`PublicKioskService.tryAppend`), with a "start a new order" option.
- Pay-first (`branches.qrPayFirst` + restaurant `upiVpa`): phone orders skip
  acceptance and are held from the kitchen until staff take the payment.
  The status page shows UPI pay links (on iOS: GPay / PhonePe / Paytm
  buttons, because a bare `upi://` link opens whatever app claimed the
  scheme, often WhatsApp), copy-UPI-ID, and "I've paid" with an optional
  reference (`POST /public/order-status/:token/paid`), which notifies staff.
  There is no payment gateway: the cashier confirms the payment. A gateway
  (Razorpay / Cashfree / PhonePe PG) would be needed for automatic
  confirmation.
- Staff "Counter mode" (`branches.counterMode`): POS starts on Takeaway and
  becomes Pay & send (kitchen gets the order once paid).

Known gap: menu items' `availableFrom` / `availableTo` (e.g. a breakfast
window) are stored but not enforced on the kiosk, POS or order creation.

## Gotchas

- Guest strings live in `apps/web/lib/i18n/dictionaries/*.json` (20 locales;
  every `en` key must exist in all). Staff `t("...")` strings need entries in
  `apps/web/lib/i18n/staff/{es,fr,it,pt}.json` or `npm test` fails.
- The `.counter-root` class (on `/c` and `/o`) resets the kiosk's 48px
  minimum tap size for phones.
- Kiosk and table tokens must be 32 lowercase hex chars.
- A kiosk/phone order needs a staff member linked to the branch
  (`user_branches`), used as the order's creator.
- Rebuild `packages/types` (`pnpm build` there) before backend `tsc` when the
  zod schemas change.
- Do not delete tracked files in `apps/backend/uploads/`; do not commit test
  uploads that appear there.

## Local checks

- Web (`apps/web`): `npx tsc --noEmit -p .`, `npx eslint <files>`, `npm test`.
- Backend (`apps/backend`): `npx tsc --noEmit -p tsconfig.json`,
  `npx jest src/...`, and the kiosk e2e against a migrated + seeded Postgres:
  `KIOSK_E2E=1 DATABASE_URL=... JWT_SECRET=x npx jest --config test/jest-e2e.json test/kiosk.e2e-spec.ts`.
- Run locally: backend `PORT=4000 node dist/src/main.js` after
  `npx nest build`; web `BACKEND_URL=http://localhost:4000 npx next dev`.
