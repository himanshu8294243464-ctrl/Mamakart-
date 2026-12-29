# MAMAKART Phase 2 — backend foundation (v0.5)

## Included
- Node.js + TypeScript + Express API scaffold
- PostgreSQL data model using Prisma
- Product/category read APIs
- Seller application intake API
- Order creation with server-side pricing, address ownership validation, transaction-based stock decrement and duplicate-line consolidation
- Helmet security headers, configurable CORS, JSON size limit, write-route rate limiting and health endpoint

## Run locally
1. Install Node.js 20+ and PostgreSQL.
2. In `backend/`, copy `.env.example` to `.env` and set `DATABASE_URL`, a strong `JWT_SECRET`, and allowed `CORS_ORIGIN`.
3. Run `npm install`.
4. Run `npx prisma generate` and `npx prisma migrate dev --name init`.
5. Run `npm run dev`.
6. Check `GET http://localhost:4000/health`.

## API routes
- `GET /health`
- `GET /api/categories`
- `GET /api/products?q=&categoryId=&page=1&limit=20`
- `POST /api/seller-applications` (rate limited)
- `POST /api/orders` (rate limited; development scaffold only)

## Required before any public launch
**Do not deploy the current write APIs publicly yet.** The order endpoint still accepts a customerId from the request and has no verified identity; rate limiting is not authentication. Implement OTP verification and signed session/JWT middleware, customer/seller/admin role checks, and derive customer identity from the verified session rather than request JSON. Also implement seller approval/product CRUD, payment gateway order creation and signed webhooks, refunds, shipping integration, image storage/CDN, audit logs, privacy/consent and legal policies, monitoring, backups, TLS, and security/load tests.

Payment secrets, OTP provider keys, database credentials and JWT secrets must remain server-side and must never be embedded in the Android APK. No real payment is captured or confirmed by this starter.
