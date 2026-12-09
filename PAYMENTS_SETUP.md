# Deploy KERRIE+ as two projects

The repository is split so the storefront and the payment backend deploy
separately:

```
/                 → static storefront (Vite + React)
/backend          → API: Upstash, orders, admin auth, Flutterwave, PayPal
```

Two Vercel projects from the same GitHub repo:

| Project | Root Directory | What it does |
|---|---|---|
| Storefront | repository root | Builds `dist/`, serves the shop and admin UI |
| API | `backend` | Runs `backend/api/*.ts`, holds all secrets |

The storefront never contains secret keys. It calls the API through
`VITE_API_URL`.

## 1. Deploy the API project first

1. Vercel → **Add New → Project** → import `cdinventory-lab/kerrie`.
2. Set **Root Directory** to `backend`.
3. Framework preset: **Other**. No build command is needed; Vercel detects
   `api/*.ts`.
4. Add the environment variables below (Production and Preview), then deploy.
5. Note the URL, e.g. `https://kerrie-api.vercel.app`.

```env
# Upstash Redis
UPSTASH_REDIS_REST_URL=...
UPSTASH_REDIS_REST_TOKEN=...
ADMIN_PASSCODE=choose-a-strong-passcode

# Frontend URL used for payment return links, no trailing slash
PUBLIC_SITE_URL=https://your-storefront.vercel.app

# Flutterwave
FLUTTERWAVE_SECRET_KEY=FLWSECK-...
FLUTTERWAVE_WEBHOOK_HASH=choose-a-webhook-secret

# PayPal
PAYPAL_CLIENT_ID=...
PAYPAL_CLIENT_SECRET=...
PAYPAL_ENV=sandbox
PAYPAL_WEBHOOK_ID=...

# Fixed FX rates: units per 1 USD
FX_USD_NGN=1550
FX_USD_GBP=0.79
FX_USD_EUR=0.92
FX_USD_CAD=1.36
```

The first `GET /api/products` seeds the four shades into Redis.

## 2. Deploy the storefront

1. Vercel → **Add New → Project** → import the same repo.
2. Root Directory: repository root (leave empty).
3. Framework preset: **Vite**. Build `npm run build`, output `dist`.
4. Add:

```env
VITE_API_URL=https://kerrie-api.vercel.app
```

5. Deploy. `vercel.json` rewrites `/payment/*` to `index.html` so the payment
   return page works.

If `VITE_API_URL` is missing or the API is unreachable, the store falls back to
browser-only local mode (useful for `npm run dev`).

## 3. Provider dashboards

### Flutterwave

- **Settings → API Keys** → copy the secret key to `FLUTTERWAVE_SECRET_KEY`.
- **Settings → Webhooks** → URL:
  `https://kerrie-api.vercel.app/api/webhooks/flutterwave`
  Secret hash → same value as `FLUTTERWAVE_WEBHOOK_HASH`.
- Enable card, bank transfer, USSD, mobile money as needed.

Flutterwave supports all five currencies, including NGN.

### PayPal

- [developer.paypal.com](https://developer.paypal.com) → **Apps & Credentials**
  → create an app → copy client ID and secret.
- `PAYPAL_ENV=sandbox` while testing, then `live` (or remove it) for real money.
- Webhook URL: `https://kerrie-api.vercel.app/api/webhooks/paypal`
- Events: `CHECKOUT.ORDER.APPROVED`, `CHECKOUT.ORDER.COMPLETED`,
  `PAYMENT.CAPTURE.COMPLETED`.
- Copy the webhook id to `PAYPAL_WEBHOOK_ID`.

PayPal does not support NGN. The bag hides PayPal for naira and offers USD, GBP,
EUR, or CAD instead.

## 4. Test

1. Open the storefront, add a tube, enter name + email.
2. Pick a currency and pay with a sandbox/test account.
3. You should land on **Payment received** with the order number.
4. Admin → Orders shows the order with **Paid · Flutterwave/PayPal** and the
   charged amount. `Total` stays in USD for reporting.
5. Refunds are issued from the provider dashboard; the payment record stays on
   the order.

## Security

- Prices and stock are recomputed by the API, not trusted from the browser.
- The provider amount must match the order's converted amount and currency.
- Flutterwave returns are re-verified through its transaction API; PayPal
  returns are captured. Webhooks verify signatures before marking paid.
- All API responses include CORS headers. Admin endpoints still require
  `x-admin-passcode`; public endpoints are intentionally public.
- Order status (`new`/`packed`/`shipped`) is separate from payment status
  (`pending`/`paid`/`failed`/`cancelled`).

## Local development

- Storefront only: `npm run dev` in the repository root → local browser mode.
- Full stack:
  1. `cd backend && vercel dev` (uses `backend/.env.local`).
  2. In the root, create `.env.local` with
     `VITE_API_URL=http://localhost:3000` and run `npm run dev`.
