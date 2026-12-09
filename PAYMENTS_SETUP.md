# Take payments with Flutterwave and PayPal

The storefront posts checkout to the Vercel functions in [`api/`](./api). The
functions price the bag in USD, convert it with fixed rates from Vercel env
vars, create a payment session, and mark the order paid only after the provider
confirms the money. The browser never sees a secret key.

## 1. Add the variables in Vercel

**Project → Settings → Environment Variables** (Production and Preview):

```env
# Shared store (see UPSTASH_SETUP.md)
UPSTASH_REDIS_REST_URL=...
UPSTASH_REDIS_REST_TOKEN=...
ADMIN_PASSCODE=choose-a-strong-passcode

# Public URL used for payment return links (no trailing slash)
PUBLIC_SITE_URL=https://your-project.vercel.app

# Flutterwave
FLUTTERWAVE_SECRET_KEY=FLWSECK-...
FLUTTERWAVE_WEBHOOK_HASH=choose-a-webhook-secret

# PayPal (start with sandbox, then switch to live)
PAYPAL_CLIENT_ID=...
PAYPAL_CLIENT_SECRET=...
PAYPAL_ENV=sandbox
PAYPAL_WEBHOOK_ID=...

# Fixed FX rates: units of currency per 1 USD
FX_USD_NGN=1550
FX_USD_GBP=0.79
FX_USD_EUR=0.92
FX_USD_CAD=1.36
```

Redeploy after changing variables. The bag shows only the providers whose keys
are present.

## 2. Flutterwave dashboard

1. Create an account at [dashboard.flutterwave.com](https://dashboard.flutterwave.com).
2. **Settings → API Keys** → copy the **Secret key** into `FLUTTERWAVE_SECRET_KEY`.
3. **Settings → Webhooks** → set the URL to
   `https://your-project.vercel.app/api/webhooks/flutterwave`
   and set a **secret hash**. Put the same value in `FLUTTERWAVE_WEBHOOK_HASH`.
4. Enable the payment methods you want (card, bank transfer, USSD, mobile money).

Flutterwave supports all five currencies in the bag, including NGN. The buyer
is sent to Flutterwave's hosted checkout, then returns to `/payment/flutterwave`
where the function verifies the transaction and amount before marking it paid.

## 3. PayPal dashboard

1. Open [developer.paypal.com](https://developer.paypal.com) → **Apps & Credentials**.
2. Create an app and copy the **Client ID** and **Secret**.
3. For testing, set `PAYPAL_ENV=sandbox` and use sandbox credentials; for real
   money set `PAYPAL_ENV=live` (or remove it) and use live credentials.
4. Add a webhook pointing at
   `https://your-project.vercel.app/api/webhooks/paypal` and subscribe to:
   - `CHECKOUT.ORDER.APPROVED`
   - `CHECKOUT.ORDER.COMPLETED`
   - `PAYMENT.CAPTURE.COMPLETED`
5. Copy the webhook id into `PAYPAL_WEBHOOK_ID`.

PayPal does **not** support NGN, so the bag hides PayPal for naira and asks the
buyer to pick USD, GBP, EUR or CAD, or use Flutterwave. The buyer returns to
`/payment/paypal`, where the order is captured and verified.

## 4. Test it

1. Deploy, open the site, add a tube, and enter a name + email.
2. Pick a currency and pay with a sandbox/test account.
3. You should land on **Payment received** with the order number.
4. Admin → Orders shows the order with a **Paid · Flutterwave/PayPal** badge and
   the charged amount/currency. `Total` stays in USD for reporting.
5. Refunds (if needed) are issued from the provider dashboard; the order in
   KERRIE+ keeps its payment record.

## What is server-side

- Bag totals and stock are recomputed in the function; the browser cannot set
  the price.
- The provider amount must match the order's converted amount and currency.
- Flutterwave: `/api/payment/verify` calls the transaction-verify API.
- PayPal: `/api/payment/verify` calls the capture API.
- Webhooks re-check signatures (and Flutterwave re-verifies the transaction)
  before marking an order paid.
- Order status (`new`/`packed`/`shipped`) is separate from payment status
  (`pending`/`paid`/`failed`/`cancelled`).

## Local development

`npm run dev` has no `/api`, so the bag falls back to the order-only flow and
the local passcode. To exercise payments locally install the Vercel CLI and run
`vercel dev` with the variables in `.env.local`. Use sandbox/test credentials.
