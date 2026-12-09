# KERRIE+ API

Separate Vercel project for the store. It owns Upstash Redis, orders, admin
auth, Flutterwave, and PayPal. The frontend is deployed from the repository
root and calls this project through `VITE_API_URL`.

## Deploy as its own Vercel project

1. In Vercel choose **Add New → Project** and import the same GitHub repo.
2. Set **Root Directory** to `backend`.
3. Framework preset: **Other** (no build step; Vercel finds `api/*.ts`).
4. Add the variables from [`.env.example`](./.env.example):
   `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `ADMIN_PASSCODE`,
   `PUBLIC_SITE_URL`, Flutterwave keys, PayPal keys, and FX rates.
5. Deploy. The API base is `https://<backend-project>.vercel.app`.

Then in the **frontend** Vercel project add:

```env
VITE_API_URL=https://<backend-project>.vercel.app
```

and redeploy the frontend.

## Endpoints

| Method | Path | Auth |
|---|---|---|
| GET | `/api/products` | public |
| PATCH | `/api/products` | admin passcode |
| POST | `/api/orders` | public (order without online payment) |
| GET/PATCH/DELETE | `/api/orders` | admin passcode |
| GET/POST | `/api/checkout` | public |
| GET | `/api/payment/verify` | public (provider return) |
| POST | `/api/webhooks/flutterwave` | webhook hash |
| POST | `/api/webhooks/paypal` | PayPal signature |
| POST | `/api/auth` | passcode |

Every response includes CORS headers (`Access-Control-Allow-Origin: *`,
`x-admin-passcode` allowed), so the separately hosted storefront can call it.

## Notes

- `lib/catalog.ts` and `lib/payments.ts` are backend copies of the frontend
  types. Keep the two in sync when changing products, currencies, or payment
  fields.
- `PUBLIC_SITE_URL` must be the **frontend** URL, because payment providers send
  buyers back to `/payment/flutterwave` or `/payment/paypal` there.
- Never put secret keys in the frontend project.
