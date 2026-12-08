# Connect KERRIE+ to Supabase

This project is wired to use one Supabase project for the storefront and every admin browser. Product edits and pictures are stored in the cloud, checkout writes a server-priced order, and the admin dashboard listens for database changes in real time.

## 1. Create the Supabase project

1. Create a project at [supabase.com/dashboard](https://supabase.com/dashboard).
2. In **Project Settings → API** (or **Connect**), copy the project URL and its **publishable** key. A legacy `anon` key also works. Never use a `service_role` or secret key in this browser app.
3. Copy `.env.example` to `.env.local`, then set:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
```

Restart `npm run dev` after changing `.env.local`. For hosting, add the same two environment variables to the hosting provider and rebuild.

## 2. Create the database and security policies

Open **SQL Editor → New query**, paste in [`supabase/schema.sql`](./supabase/schema.sql), and run it once. It creates the four-product catalogue, private customer orders, verified-admin policies, the public product-photo bucket, and the secure `place_kerrie_order` checkout function. Running it again will not overwrite existing product edits.

## 3. Create a real admin login

1. In **Authentication → Users**, create/invite your own email account and give it a strong password. Disable public sign-ups in **Authentication → Settings** so customers cannot create dashboard accounts.
2. Copy that user's UUID from the Users table.
3. Run this in the SQL Editor, replacing the example UUID:

```sql
insert into public.kerrie_admins (user_id)
values ('00000000-0000-0000-0000-000000000000');
```

The admin signs in with that email and password at `https://YOUR_SITE/#/admin`. The old `kerrie2026` demo passcode is only used when cloud credentials are absent; it is not used in cloud mode.

## 4. Check the live connection

Open the site, sign in at `#/admin`, then place a test storefront order in another browser or private window. It should appear in **Admin → Orders** without a refresh. Product name, price, availability, and uploaded photo edits should also appear in every open storefront after saving. In Admin → Settings, the data location should read **Cloud connected**.

## Security and checkout notes

- Browser code uses only the public/publishable key. Row Level Security restricts order/customer data and product writes to UUIDs added to `kerrie_admins`.
- Checkout validates current price and availability in Postgres, not in the browser. It records an order but does **not** charge a payment method. Add a payment provider before accepting real payments.
- Existing demo data in a browser is not silently uploaded. Before setup, use **Admin → Settings → Download backup**. After cloud setup and admin sign-in, use **Restore backup** to upload the saved product names, prices, descriptions, availability, and pictures to Supabase Storage. Old local demo orders are deliberately not imported as real customer orders.
- Orders and customer email addresses are personal data. Configure retention, access, and privacy notices before a public launch.