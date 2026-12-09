# Connect KERRIE+ to Upstash

Upstash Redis stores products, uploaded pictures, and orders. It is used only by
the **backend** project (`backend/`), which also handles Flutterwave and PayPal.
See [`PAYMENTS_SETUP.md`](./PAYMENTS_SETUP.md) for the full two-project deploy.

## Quick version

1. Vercel → your **API** project (Root Directory `backend`) → **Storage**.
2. Choose **Upstash** → **Redis** → create a database.
3. Connect it to the API project. Vercel adds:

```env
UPSTASH_REDIS_REST_URL=...
UPSTASH_REDIS_REST_TOKEN=...
```

The code also accepts the older Vercel KV names (`KV_REST_API_URL`,
`KV_REST_API_TOKEN`).

4. Add `ADMIN_PASSCODE` in the same project (falls back to `kerrie2026`).
5. Redeploy the API, then set `VITE_API_URL` in the **storefront** project and
   redeploy that too.
6. Open the site → `/#/admin`, sign in, and check that the banner says
   **Upstash connected**.

The first `GET /api/products` seeds the four shades, so the store is usable
immediately.

## Local development

`npm run dev` alone has no API, so the app falls back to browser storage
(passcode `kerrie2026`). For the real backend, run `cd backend && vercel dev`
with the variables in `backend/.env.local`, and set
`VITE_API_URL=http://localhost:3000` in the root `.env.local`.
