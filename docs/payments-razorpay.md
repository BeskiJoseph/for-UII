# Razorpay payments

Magical Mails takes payments with Razorpay Standard Checkout. The **same code** runs in Test Mode and Live Mode;
only environment variables change. This page covers local setup, a full test payment, webhooks, switching to Live
Mode, and what is still required before real money.

- [1. How it works](#1-how-it-works)
- [2. Configuration](#2-configuration)
- [3. Database migrations](#3-database-migrations)
- [4. Run it locally](#4-run-it-locally)
- [5. Complete a Test Mode payment](#5-complete-a-test-mode-payment)
- [6. Webhooks on your machine](#6-webhooks-on-your-machine)
- [7. Verify payment and fulfilment](#7-verify-payment-and-fulfilment)
- [8. Refunds](#8-refunds)
- [9. Automated tests](#9-automated-tests)
- [10. Switching to Live Mode](#10-switching-to-live-mode)
- [11. Before you accept real payments](#11-before-you-accept-real-payments)
- [12. Operations and troubleshooting](#12-operations-and-troubleshooting)

---

## 1. How it works

```
Browser                         API (NestJS)                          Razorpay
  | POST /v1/checkout  ----------> validate cart, price from DB,
  |                                one unpaid order per customer (reused if identical)
  |                                orders.create(amount in paise, receipt = order id) ---->
  | <---- keyId, razorpayOrderId, amount, currency  (no secrets)
  | open Razorpay Checkout ---------------------------------------------------------> customer pays
  | <---- razorpay_payment_id, razorpay_order_id, razorpay_signature
  | POST /v1/orders/:id/payment/verify -> own order? signature (HMAC-SHA256, key secret)? 
  |                                       payments.fetch(...) <------------------------> captured?
  |                                       amount + currency + order match?  -> PAID + jobs (once)
  |                                       Razorpay webhooks (HMAC of raw body, webhook secret) --> same code path
```

Key properties:

- The browser never decides "paid". The API marks an order paid only after the payment is confirmed with Razorpay
  (server-side fetch) or by a correctly signed webhook, and only if amount, currency and order id match.
- There is one place where an order becomes paid and production jobs are created
  (`apps/api/src/payments/fulfilment.ts`). It runs under a row lock on the order, with a conditional
  `PENDING_PAYMENT -> PAID` update, so a browser callback, a webhook and the sweeper arriving together create
  fulfilment exactly once. `ProductionJob.orderItemId` is also unique.
- A customer can have **one** unpaid order. Repeating the same checkout (double click, second tab, refresh, retry
  after a timeout) returns that order and its Razorpay order; a changed cart or address replaces it. Enforced by
  a per-customer lock and a database unique index.
- If Razorpay is down, checkout answers `503` and nothing is charged. It never falls back to the fake payment.
- A payment that arrives after its order was cancelled or replaced is refunded automatically and never fulfilled.
- Unpaid orders expire (default 60 min). Before cancelling, a background sweeper asks Razorpay whether the order
  was in fact paid (lost webhook) and completes it if so.
- Refunds are `REQUESTED` until Razorpay confirms (`refund.processed`); only then are they `PROCESSED`.

### API routes

| Route | Who | Purpose |
|---|---|---|
| `POST /v1/checkout` | customer | Create/reuse the unpaid order and its Razorpay order. Returns `payment: { provider:"razorpay", keyId, razorpayOrderId, amount, currency, mode, ... }` |
| `POST /v1/orders/:id/payment` | customer | Re-open payment for an unpaid order (retry / resume). Same Razorpay order every time |
| `POST /v1/orders/:id/payment/verify` | customer | Browser callback. Verified server-side; returns `paid` / `pending` / `failed` / `refunding` / `review` |
| `POST /v1/webhooks/razorpay` | Razorpay | Signed webhook (public route; authenticity = HMAC of the raw body) |
| `GET /v1/me/orders/:id` | customer | Now includes `payment: { status, canRetry }` (`paid` only after verification) |
| `POST /v1/admin/orders/:id/refund` | admin | Body `{ amount, reason, idempotencyKey }`. See [Refunds](#8-refunds) |
| `GET /v1/admin/orders/:id` | admin | Now lists payments (mode, ids, failure reason) and refunds (status, source) |
| `POST /v1/orders/:id/pay-test` | customer | **Fake provider only.** Always `403` when Razorpay is selected |

---

## 2. Configuration

### Variables (API only)

All payment variables belong to the **API**: `apps/api/.env` (git-ignored; a template is `apps/api/.env.example`).
The storefront and admin need **no** Razorpay variables: the API sends the public Key ID to the browser with each
checkout. Never create a `NEXT_PUBLIC_RAZORPAY_*` variable, and never put the Key Secret in a storefront or admin file.

| Variable | Required | Meaning |
|---|---|---|
| `PAYMENT_PROVIDER` | no (default `razorpay`) | `razorpay`, or `fake` for isolated automated tests only |
| `RAZORPAY_MODE` | yes (Razorpay) | `test` or `live` |
| `RAZORPAY_KEY_ID` | yes | `rzp_test_...` or `rzp_live_...` (public) |
| `RAZORPAY_KEY_SECRET` | yes | Key Secret (server only) |
| `RAZORPAY_WEBHOOK_SECRET` | yes | The secret you enter when creating the webhook in the dashboard. Different from the Key Secret, at least 16 characters |
| `ALLOW_FAKE_PAYMENTS` | no (default `false`) | Explicit opt-in required for `PAYMENT_PROVIDER=fake` |
| `ORDER_PENDING_TTL_MINUTES` | no (default `60`) | How long an unpaid order is held |
| `PAYMENT_SWEEPER_INTERVAL_SECONDS` | no (default `300`) | Housekeeping interval; `0` disables |
| `RAZORPAY_API_TIMEOUT_MS` | no (default `15000`) | Timeout for calls to Razorpay |

The old `PAYMENTS_MODE` variable is gone (the API warns if it is still set).

### Startup validation

The API **refuses to start** (and lists the problems, never the values) when:

- a key, the secret or the webhook secret is missing, still a placeholder (`REPLACE...`, `xxxx`), or too short;
- `RAZORPAY_MODE` and the key prefix disagree (a `rzp_live_` key with `RAZORPAY_MODE=test`, or the reverse);
- `RAZORPAY_MODE=live` and `NODE_ENV` is not `production` (a developer machine cannot charge real cards);
- the webhook secret equals the Key Secret;
- `PAYMENT_PROVIDER=fake` is combined with `NODE_ENV=production`, without `ALLOW_FAKE_PAYMENTS=true`, with
  `RAZORPAY_MODE=live`, or with a live key id present;
- `ALLOW_FAKE_PAYMENTS=true` is set while `NODE_ENV=production`.

On a successful start the log says which mode is active, e.g.
`payments: razorpay TEST MODE (no real money), key rzp_test_...ab12`. Secrets are never logged.

### Setting up your downloaded Test Mode keys

1. In the Razorpay Dashboard switch to **Test Mode**, open *Account & Settings -> API keys*, generate a key pair,
   and download it. Keep the file out of the repository.
2. Copy `apps/api/.env.example` to `apps/api/.env` if you do not have one (the real `.env` is git-ignored).
3. Set in `apps/api/.env`:
   ```
   PAYMENT_PROVIDER=razorpay
   RAZORPAY_MODE=test
   RAZORPAY_KEY_ID=rzp_test_...            # from the downloaded file
   RAZORPAY_KEY_SECRET=...                 # from the downloaded file
   RAZORPAY_WEBHOOK_SECRET=...             # you invent this, see section 6
   ```
   Generate a webhook secret with `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`.
4. Do not paste the secret into chat, tickets or commits.

---

## 3. Database migrations

The project now uses **Prisma migrations** (`apps/api/prisma/migrations`). Do not use `prisma db push` on any
database that matters.

- `20261020000000_baseline` is the schema exactly as it was before Razorpay (what `db push` created).
- `20261020000100_razorpay_payments` adds the payment session fields, `PaymentWebhookEvent`, refund tracking, and
  constraints. It is additive: no table, column or row is dropped.

The Prisma CLI reads `DATABASE_URL` from the **environment**, not from `.env`; if it is unset it falls back to the
local dev URL (`localhost:5433/magicalmails`). Set it explicitly for any other database.

### New, empty database

```bash
pnpm --filter @magicalmails/api exec prisma migrate deploy
pnpm --filter @magicalmails/api db:seed
```

### Existing database (created earlier with `db push`)

1. **Back it up first** (`pg_dump -Fc magicalmails > backup.dump`).
2. Tell Prisma the baseline is already applied (this changes nothing in your data), then apply the new migration:
   ```bash
   pnpm --filter @magicalmails/api exec prisma migrate resolve --applied 20261020000000_baseline
   pnpm --filter @magicalmails/api exec prisma migrate deploy
   ```
3. What the second migration does to existing data, and nothing else:
   - If a customer has several unpaid (`PENDING_PAYMENT`) orders, all but the newest are set to `CANCELLED` with
     `cancelReason = 'superseded_by_migration'` (unpaid and not in production; the rows are kept). This is needed
     for the one-unpaid-order-per-customer index.
   - Paid orders, payments (including legacy `succeeded` ones) and refunds are untouched. A refund whose order no
     longer exists keeps its row; the new foreign key is then left `NOT VALID` (enforced for new rows) and a
     `NOTICE` tells you how to validate it later.

The Docker dev image and `setup-server.sh` now run `prisma migrate deploy`.

---

## 4. Run it locally

You need Node 24 and pnpm 12 (see `package.json`), a PostgreSQL database and the S3-compatible store.

```bash
pnpm install
pnpm infra:up                              # Postgres :5433, MinIO-compatible S3 :8000 (Docker)
pnpm --filter @magicalmails/api exec prisma migrate deploy
pnpm --filter @magicalmails/api db:seed
pnpm dev                                   # API :4000, storefront :3000, admin :3001
```

Without Docker: point `DATABASE_URL` at any PostgreSQL 14+ database and run an S3-compatible service.

Check the API terminal for the line `payments: razorpay TEST MODE (no real money)`. If the API exits with
`Invalid payment configuration`, fix the listed variables.

Storefront env (`apps/storefront/.env.local`) needs only `NEXT_PUBLIC_API_URL=http://localhost:4000` (public) and
`API_INTERNAL_URL`. Nothing secret.

---

## 5. Complete a Test Mode payment

1. Open http://localhost:3000, sign up or log in, design a card and add it to the cart.
2. Cart -> **Checkout**, fill in a delivery address (India: a 6-digit PIN such as `560001`), **Continue to payment**.
3. The pay screen shows the order total and the amber *Test mode* notice. Click **Pay**.
4. In the Razorpay window use one of Razorpay's test instruments (see their *Test card details* and *Test UPI
   ID details* pages; these can change):
   - **Card:** Visa `4100 2800 0000 1007` (or Mastercard `5555 5100 0008 1006`), any future expiry, any CVV. On
     the mock bank page, a random 4-10 digit OTP succeeds and a OTP shorter than 4 digits fails.
   - **UPI:** `success@razorpay` succeeds, `failure@razorpay` fails.
5. After success the storefront says *Confirming your payment...* and then opens the order page with
   *Your payment is confirmed*. That message appears only after the API verified the payment with Razorpay.
6. Try the failure paths too: a failed payment, closing the Razorpay window, refreshing the pay screen, opening
   the order from *My orders* and using **Pay** again. None of them creates a second order.

---

## 6. Webhooks on your machine

Webhooks are the safety net (closed browser tab, lost connection). Everything works for a normal test without them,
but you should test them before going live.

Razorpay must reach a **public HTTPS** URL. Its dashboard rejects `localhost`, any URL containing `razorpay`, and
common tunnel domains (`ngrok.io`, `loca.lt`, `webhook.site`, `requestbin.com`, ...). Razorpay suggests **zrok**.

1. Install zrok and create a free account (https://zrok.io), then `zrok enable <token>`.
2. Expose the API: `zrok share public localhost:4000` and note the `https://....share.zrok.io` URL.
3. Dashboard (**Test Mode**) -> *Account & Settings* -> *Webhooks* -> *+ Add New Webhook*:
   - **URL:** `https://<your-zrok-url>/v1/webhooks/razorpay`
   - **Secret:** the same value as `RAZORPAY_WEBHOOK_SECRET` in `apps/api/.env`
   - **Events:** `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `refund.created`,
     `refund.processed`, `refund.failed`
   - In Test Mode, Razorpay asks for the OTP `754081` when you create or edit a webhook.
4. Restart the API after changing the secret. Make a test payment and watch the API log: a webhook arrives as
   `Order ... paid (source webhook)` or, if the browser callback came first, is acknowledged without changes.
5. In the dashboard's webhook delivery list, every delivery should be `200`. Razorpay needs a 2xx within **5
   seconds** and retries with back-off for 24 hours; the API answers `500` only on an internal error (so
   Razorpay retries) and `401` for a bad signature.

Webhook security as implemented: HMAC-SHA256 of the **exact raw bytes** with the webhook secret (constant-time
compare), a 256 KB size cap, deduplication on `X-Razorpay-Event-Id` (table `PaymentWebhookEvent`), and only a
redacted summary is stored (no card, UPI, email or phone data).

---

## 7. Verify payment and fulfilment

- **Storefront:** *My orders* -> the order shows *Paid, in the queue*.
- **Admin app** (http://localhost:3001) -> *Orders* -> the order: payment rows (provider, mode, Razorpay ids,
  failure reason) and refunds; *Queue* shows one production job per order line.
- **API log:** `Order <id> paid (source client_verify | webhook | sweeper)`. Exactly one such line per order.
- **Razorpay dashboard** (Test Mode) -> *Transactions -> Payments*: status *Captured*.
- **SQL**, for an order id:
  ```sql
  SELECT status, "paidAt", "cancelReason" FROM "Order" WHERE id = '<order id>';
  SELECT status, "providerOrderId", "providerPaymentId", livemode, "failureReason" FROM "Payment" WHERE "orderId" = '<order id>';
  SELECT count(*) FROM "ProductionJob" j JOIN "OrderItem" i ON i.id = j."orderItemId" WHERE i."orderId" = '<order id>';
  SELECT "eventType", status, attempts, error FROM "PaymentWebhookEvent" ORDER BY "receivedAt" DESC LIMIT 20;
  ```

Payment statuses: `created` -> `attempted`/`failed` (retryable) -> `authorized` -> `captured`; `review` means an
amount/currency mismatch or a conflicting capture that needs a person (the order is **not** fulfilled).
`captured` is final: a late `failed` event can never overwrite it.

---

## 8. Refunds

There is no refund screen in the admin app yet; use the API as an admin (cookie session, `Origin` header of the
admin site):

```
POST /v1/admin/orders/<order id>/refund
{ "amount": 4000, "reason": "Customer asked", "idempotencyKey": "refund-PG-1042-001" }
```

- `amount` is in minor units (paise/cents). It is reserved under the order lock and cannot exceed what is left.
- Re-sending the same `idempotencyKey` returns the same refund; reusing a key for a different amount is `409`.
- The response has `moneyReturned: false` until Razorpay confirms (`refund.processed`); the refund then becomes
  `PROCESSED`. A rejected refund becomes `FAILED` and frees the amount.
- A **full** refund also cancels every unshipped production job and the order, in the same locked transaction, so
  nothing is printed or shipped afterwards. Jobs already shipped are left alone. Partial refunds do not touch
  production.
- Refunds created in the Razorpay dashboard are picked up by webhook and recorded as `provider_dashboard`.
- Refunds of payments made with the fake test provider are bookkeeping only and never call Razorpay.

---

## 9. Automated tests

No test contacts Razorpay: the gateway is replaced by a scripted fake.

```bash
# Unit tests (config rules, signatures, existing specs). DB-backed specs are skipped.
pnpm --filter @magicalmails/api test

# Full payment suite against a DISPOSABLE PostgreSQL database whose name contains "test".
# Apply the migrations to it first.
export TEST_DATABASE_URL=postgresql://user:pass@localhost:5432/magicalmails_payments_test
DATABASE_URL=$TEST_DATABASE_URL pnpm --filter @magicalmails/api exec prisma migrate deploy
pnpm --filter @magicalmails/api test
```

The DB specs refuse to run unless the database name contains `test`. They cover: signatures, configuration rules
(including the fake-payment ban in production), checkout idempotency and 10-way concurrency, browser verification
(invalid signature, wrong order, other customer, amount/currency mismatch, failed/cancelled/retried payments,
5 simultaneous callbacks), webhooks over real HTTP (raw-body signature, duplicates, out-of-order events, retries),
late payments, sweeper recovery, refunds (idempotency, concurrency, partial/full, provider rejection, lost
responses, order-lock serialisation).

### The older integration and Playwright suites

`tests/integration` and `tests/e2e` need a running API, Postgres and S3, and they use the **simulated** payment.
Start the API for them with:

```
PAYMENT_PROVIDER=fake
ALLOW_FAKE_PAYMENTS=true
NODE_ENV=development
```

(The API will not start like this with `NODE_ENV=production`.) Changes made to these suites: the refund calls
send an `idempotencyKey`; fixtures create a captured payment (refunds now require a real payment record); the
journey clicks *Pay ... (simulated)* and expects the new confirmation text. The real Razorpay window is third-party
UI and is covered by the manual steps in section 5, not by Playwright.

---

## 10. Switching to Live Mode

Nothing in the code changes. On the production server, in the API environment only:

```
NODE_ENV=production
PAYMENT_PROVIDER=razorpay
RAZORPAY_MODE=live
RAZORPAY_KEY_ID=rzp_live_...
RAZORPAY_KEY_SECRET=...            # Live Mode secret
RAZORPAY_WEBHOOK_SECRET=...        # a NEW secret for the Live Mode webhook
```

Then, in the Razorpay Dashboard in **Live Mode**, create a webhook to `https://api.<your-domain>/v1/webhooks/razorpay`
with the same events and the live webhook secret. Test and Live Mode have separate keys, separate webhooks and
separate data. Restart the API and confirm the log line says `LIVE MODE (real money)`.

Rolling back is the reverse: put Test Mode keys and `RAZORPAY_MODE=test` back.

---

## 11. Before you accept real payments

This integration being built does **not** make the site ready for real money. Still to do:

**Razorpay account**
- Complete account activation / KYC, bank account and business details so Live Mode keys are issued.
- Website verification: Razorpay reviews the live site. Have working pages for terms, privacy policy,
  **cancellation and refund policy**, shipping/delivery policy and contact details, and real products and prices.
- Confirm payment methods, the **payment capture** setting (automatic capture is simplest; the API also captures
  authorized payments itself), and settlement details.
- Prices are shown in INR and CAD. Charging **CAD** (the Canada market) needs international payments enabled on
  your Razorpay account; otherwise Canadian checkouts will fail with a clear error and no charge.

**Application and security**
- Replace the **sample tax and shipping values** in `apps/api/src/pricing/pricing.ts` (GST/HST/PST rates, shipping)
  with figures confirmed by your accountant.
- Deploy with `NODE_ENV=production` (the old guide said `development`; that disables the production safeguards).
- Serve everything over HTTPS; add TLS to the nginx template (it only listens on port 80).
- Fix proxy trust: the documented `TRUST_PROXY=1` does not make Fastify use `X-Forwarded-For`; use the proxy's
  address instead (e.g. `127.0.0.1`), otherwise every customer shares one IP for rate limits and audit logs.
- Take a database backup, run `migrate deploy` on production (section 3), and rehearse a restore.
- Add monitoring and alerting for webhook failures (`PaymentWebhookEvent.status = 'failed'`), payments in
  `review`, refunds stuck in `REQUESTED`, and API errors. Razorpay emails you if a webhook is disabled.
- Keep keys in a secret manager or protected `.env`; rotate them if exposed. Rotate the webhook secret in both
  places at once (Razorpay verifies old retries with the old secret).
- Rotate the Bedrock token found committed in `settings.json` (separate audit finding SEC-001).
- Decide the customer-facing refund process and who may refund; consider building the admin refund screen.
- Do a final rehearsal in Live Mode with a small real payment and a refund before launch.

**Compliance:** card data never touches your servers (Razorpay Checkout runs in its own iframe), which keeps your
PCI DSS scope small, but you remain responsible for your own obligations. Take professional advice on tax, refund
and consumer-law requirements for India and Canada.

---

## 12. Operations and troubleshooting

| Symptom | Likely cause / what to do |
|---|---|
| API exits with `Invalid payment configuration` | Fix the variables it lists; mode and key prefix must agree |
| Checkout says "could not reach the payment provider" | Razorpay unreachable or key rejected; nothing was charged; the order is kept and reused on retry |
| Pay screen: "Online payment is not available for this order right now" | Razorpay rejected order creation (wrong keys, CAD not enabled, ...). See API log `Razorpay rejected orders.create` |
| Razorpay window never opens | Content-Security-Policy blocks `checkout.razorpay.com`; check the browser console and `apps/storefront/src/proxy.ts` |
| Paid but the order stays unpaid | Webhook not configured/reachable. The browser callback or the sweeper (every 5 min) completes it; check `PaymentWebhookEvent` |
| Payment in status `review` | Amount/currency mismatch or conflicting capture; investigate in the Razorpay dashboard, refund if needed. It is never fulfilled automatically |
| Customer paid after the order expired/was replaced | Refunded automatically (`source = auto_late_capture`); the refund stays `REQUESTED` until Razorpay confirms |
| Refund stuck in `REQUESTED` | The sweeper looks it up at Razorpay by its receipt (from 2 minutes on) and adopts it if found; it re-sends only if Razorpay has no such refund AND the unconfirmed attempt is over 10 minutes old |
| Webhook shows `401` in the dashboard | Webhook secret in the dashboard differs from `RAZORPAY_WEBHOOK_SECRET` (or the wrong mode's secret) |

Known limits: refunds only through the API (no admin screen); a full refund that Razorpay later rejects leaves the
order cancelled and needs manual follow-up; the sweeper runs inside the API process (safe with several instances,
but disable it with `PAYMENT_SWEEPER_INTERVAL_SECONDS=0` if you prefer a separate scheduler).
