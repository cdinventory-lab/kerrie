# Deploy KERRIE+

The repository is split so the storefront and the store backend deploy
separately:

```
/                 → static storefront (Vite + React)
/backend          → API: Upstash Redis, orders, admin auth
```

Two Vercel projects from the same GitHub repo:

| Project | Root Directory | What it does |
|---|---|---|
| Storefront | repository root | Builds `dist/`, serves the shop and admin UI |
| API | `backend` | Runs `backend/api/*.ts`, holds the Upstash credentials |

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
# Upstash Redis — use Vercel → Storage → Upstash Redis and connect it here.
UPSTASH_REDIS_REST_URL=...
UPSTASH_REDIS_REST_TOKEN=...
ADMIN_PASSCODE=choose-a-strong-passcode
```

The first `GET /api/products` seeds the four shades into Redis.

## 2. Add storage (Upstash)

In the **API** project: **Storage → Create Database → Upstash Redis**.

- Name it `kerrie`, pick the region closest to your customers, and connect it
  to the API project. Vercel adds `UPSTASH_REDIS_REST_URL` and
  `UPSTASH_REDIS_REST_TOKEN` automatically.
- **Redeploy** the API after connecting.

## 3. Deploy the storefront

1. Vercel → **Add New → Project** → import the same repo.
2. Root Directory: repository root (leave empty).
3. Framework preset: **Vite**. Build `npm run build`, output `dist`.
4. Add:

```env
VITE_API_URL=https://kerrie-api.vercel.app
```

5. Deploy.

If `VITE_API_URL` is missing or the API is unreachable, the store falls back to
browser-only local mode (useful for `npm run dev`).

## 4. What works

- Products, uploaded pictures, and orders are stored in **Upstash Redis** and
  shared by every browser visiting the site.
- Checkout places an order in the shared store: **Place order** (no online
  payment yet — no card details are collected anywhere).
- Admin at `/#/admin` shows **Upstash connected**; orders arrive there from any
  browser.

## Security

- Prices and stock are recomputed by the API, not trusted from the browser.
- Admin endpoints require `x-admin-passcode`, checked against
  `ADMIN_PASSCODE`. Public endpoints are intentionally public.
- Order status (`new`/`packed`/`shipped`/`cancelled`) is tracked in admin.

## Local development

- Storefront only: `npm run dev` in the repository root → local browser mode.
- Full stack:
  1. `cd backend && vercel dev` (uses `backend/.env.local`).
  2. In the root, create `.env.local` with
     `VITE_API_URL=http://localhost:3000` and run `npm run dev`.
