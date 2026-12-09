# KERRIE+ API

Separate Vercel project for the store. It owns Upstash Redis (products,
pictures, and orders) and admin auth. The frontend is deployed from the
repository root and calls this project through `VITE_API_URL`.

## Deploy as its own Vercel project

1. In Vercel choose **Add New → Project** and import the same GitHub repo.
2. Set **Root Directory** to `backend`.
3. Framework preset: **Other** (no build step; Vercel finds `api/*.ts`).
4. Add the variables from [`.env.example`](./.env.example):
   `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `ADMIN_PASSCODE`.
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
| POST | `/api/orders` | public |
| GET/PATCH/DELETE | `/api/orders` | admin passcode |
| POST | `/api/auth` | passcode |

Every response includes CORS headers (`Access-Control-Allow-Origin: *`,
`x-admin-passcode` allowed), so the separately hosted storefront can call it.

## Notes

- `lib/catalog.ts` is a backend copy of the frontend types. Keep the two in
  sync when changing products or order fields.
- The storefront is the single source of truth for prices displayed to
  customers; orders are priced by the backend from the stored catalogue.
- Never put secret keys in the frontend project.
