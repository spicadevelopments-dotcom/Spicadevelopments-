# Super Love Beauty

A mobile-first beauty storefront for **Super Love Beauty Services**.

## Approved business configuration

- App name: Super Love Beauty
- Business name: Super Love Beauty Services
- Currency: UGX
- Fulfilment: delivery and shop pickup
- Payment methods planned: MTN Mobile Money, Airtel Money and cash on delivery
- Checkout: guest checkout with optional customer accounts
- Administration: one main administrator
- Promotions planned: discounts
- Business location: Kisenyi Tax Park, opposite Gwanda Mall
- Business phone: 0741 400 500
- Initial owner sign-in email: spicadevelopments@gmail.com (not yet provisioned in Supabase Auth)

## Technology

React, TypeScript, Vite, Supabase, Vitest and ESLint. A web app manifest is present; service-worker registration and final install icons are not yet configured.

## Local development

1. Install Node.js 22 or newer.
2. Copy `.env.example` to `.env.local` when connecting to the Supabase project.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Never put a Supabase service-role or secret key in a Vite environment variable.
4. Run:

```sh
npm install
npm run dev
npm test
npm run lint
npm run typecheck
npm run build
```

Without Supabase configuration, the development build uses clearly illustrative demo products. A production build without Supabase configuration does not show demo inventory.

## Current implementation status

- Responsive storefront, search, category filtering, shopping bag quantity controls and an in-memory wishlist.
- Reads active product records from Supabase when the public URL and publishable key are configured.
- Owner-only product, category and order administration is implemented; owner account provisioning remains a separate secure setup step.
- Admins can update fulfilment and payment status. Payment can be marked paid only through an explicit owner confirmation, and cancelling an order restores reserved stock transactionally.
- Checkout source includes server-side price/stock/discount validation, atomic order creation, guest order access codes, order tracking and per-phone rate limiting.
- Supabase schema and Row Level Security policies exist for profiles, categories, products, discounts, orders and order items.
- Product image storage is public-read and restricted to admin writes.
- Anonymous database permissions are limited to public catalogue reads; anonymous access to profiles and orders is denied.

## Not ready for real orders

- Checkout remains a placeholder; there is no order submission endpoint or guest-order ownership mechanism.
- No payment gateway is connected. Mobile Money receipts must never be treated as paid until the owner verifies them.
- Admin sign-in, owner account provisioning, product management UI and order management UI are not implemented.
- The Supabase project has no active product records yet.
- PWA service-worker registration, app icons based on the supplied business logo and installability verification remain outstanding.
- No hosting provider or production environment variables have been configured.

Do not advertise the storefront as accepting orders until checkout, inventory validation, admin access, payment verification and end-to-end tests have been completed.
