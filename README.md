# Super Love Beauty

A mobile-first beauty storefront for **Super Love Beauty Services**.

## Approved business configuration

- App name: Super Love Beauty
- Business name: Super Love Beauty Services
- Currency: UGX
- Fulfilment: delivery and shop pickup
- Payment methods: MTN Mobile Money, Airtel Money, cash on delivery and pay on pickup
- Checkout: guest checkout with optional authenticated customer sessions
- Administration: owner-only access through Supabase Auth
- Promotions: percentage and fixed-amount discount codes
- Business location: Kisenyi Tax Park, opposite Gwanda Mall
- Business phone: 0741 400 500
- Owner identity: to be configured by the business owner; no developer email or default password is assigned

## Technology

React 18, TypeScript, Vite, Supabase, Vitest and ESLint. A web app manifest and production service-worker registration are present. Provisional vector brand assets and install icons are included; native platform icon formats and real-device installation/offline testing remain outstanding.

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

## Implemented

- Responsive storefront, search, category filtering, shopping bag quantity controls and an in-memory wishlist.
- Live active-product catalogue from Supabase.
- Owner-only product and category management, including product image uploads.
- Owner order dashboard with status updates and explicit payment verification.
- Owner discount management for percentage and fixed UGX discounts, minimum order values, optional start/end times and usage limits.
- Server-side checkout validation and authoritative price/stock/discount calculations.
- Atomic order creation and stock deduction, guest order access codes, private order tracking and per-phone checkout rate limiting.
- Cancellation restores reserved inventory; cancelled orders cannot be reopened.
- Supabase Row Level Security policies protect customer and administrative data.
- Product image storage is public-read and restricted to owner writes.
- Mobile Money payments are never automatically marked as paid; the owner must verify receipt.

## Pre-launch requirements

The code and database are implemented, but the live store is not yet ready to accept public orders. Complete and verify these items first:

1. The business owner must provide their own email address for a Supabase Auth invitation. Assign the `admin` app-metadata claim only through a trusted server-side process, then send the secure invitation so the owner can set their own password. No default owner password is stored in the app. Never share the password or service-role key.
2. Add real categories, product names, prices, stock quantities and product images.
3. Review the vector brand artwork against the supplied original logo, add platform-specific raster install icons, and test service-worker caching and installation on Android and iOS.
4. Configure free production hosting and set only the public Supabase URL and publishable key in the frontend.
5. Run live HTTP acceptance tests for guest checkout, discount limits, stock contention, guest tracking, admin login, order updates and cancellation.
6. Track the complete database migration history in the repository. The currently tracked migration files do not yet represent the full remote schema history.
7. Add a committed npm lockfile and configure branch protection so required CI checks cannot be bypassed.

No payment gateway is connected. The website records customer-selected payment methods only; customers pay separately and the owner verifies receipt.

Do not advertise the storefront as accepting orders until the client-owned administrator account, catalogue, production hosting, PWA assets and end-to-end acceptance tests are complete.
