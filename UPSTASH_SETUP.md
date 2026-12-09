# Connect KERRIE+ to Upstash on Vercel

> Taking card payments? See [`PAYMENTS_SETUP.md`](./PAYMENTS_SETUP.md) for
> Flutterwave and PayPal keys, webhooks, currencies, and test steps.

The storefront and admin talk to Upstash Redis through the Vercel functions in
[`api/`](./api). Products, uploaded pictures, and orders live in Redis, so every
browser sees the same catalogue and orders arrive in the admin dashboard.

## 1. Create the Upstash database

1. Open the [Vercel dashboard](https://vercel.com/dashboard) → your project → **Storage**.
2. Choose **Upstash** → **Redis** → create a database in the region closest to you.
3. Connect it to this project. Vercel adds these variables automatically:

```env
UPSTASH_REDIS_REST_URL=...
UPSTASH_REDIS_REST_TOKEN=...
```

The code also accepts the older Vercel KV names (`KV_REST_API_URL`,
`KV_REST_API_TOKEN`).

## 2. Set the admin passcode

In **Project → Settings → Environment Variables**, add:

```env
ADMIN_PASSCODE=choose-a-strong-passcode
```

If you skip it, the passcode falls back to `kerrie2026`. Set a real one before
launch. The storefront never sees this value: `/api/auth` checks it and admin
writes require the `x-admin-passcode` header.

Redeploy after adding variables.

## 3. Deploy

- Framework preset: **Vite** (also pinned in `vercel.json`)
- Build command: `npm run build`
- Output directory: `dist`
- No other configuration is needed. The functions in `api/` are deployed
  automatically.

The first `GET /api/products` seeds the four shades into Redis, so the store is
usable immediately. Sign in at `/#/admin`.

## Local development

`npm run dev` has no `/api` server, so the app falls back to browser storage and
accepts the local passcode `kerrie2026`. To run the functions locally, install
the Vercel CLI and use `vercel dev` with the Upstash variables in `.env.local`.

## Notes

- Product photos are compressed in the browser and stored in Redis as data URLs.
  Each picture must stay under about 650 KB; larger files are rejected.
- Orders are priced and stock-checked in the function, not in the browser.
- No payment is taken at checkout.
- Backups in **Admin → Settings** still work in both modes.
