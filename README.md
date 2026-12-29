# MAMAKART Android + API Starter (v0.9)

Development foundation for the MAMAKART all-India marketplace.

## Included
- Android Jetpack Compose customer-app prototype: branded home, categories, sample search/products, product detail, in-memory cart and wishlist, login/signup UI, seller application UI, checkout summary, and seller/admin dashboard preview screens.
- Node.js + TypeScript + Express API with PostgreSQL/Prisma models.
- Public category/product reads and seller application intake.
- Order creation with address ownership validation, duplicate-line aggregation, stock checks, conditional stock decrement, and pending-payment status.
- Admin API protected by server-side `ADMIN_API_KEY`: summary, orders, fulfilment transitions, seller application decisions, category creation, and product moderation.
- Customer OTP authentication API (development OTP only), signed 7-day customer bearer tokens, `/api/me`, and authenticated order creation tied to the logged-in customer. Production OTP is blocked until an SMS provider is configured.
- Dockerfile and Docker Compose scaffold for API + PostgreSQL; `/health` and database-aware `/ready` probes.
- Helmet, CORS configuration, JSON body limit, request rate limiting, and setup notes.

## Run backend locally
1. Install Node.js 20+ and PostgreSQL.
2. `cd backend && npm install`
3. Copy `.env.example` to `.env`; set `DATABASE_URL` and a unique random `ADMIN_API_KEY` (32+ characters).
4. `npm run prisma:generate`
5. For local development bootstrap: `npm run prisma:migrate -- --name init`
6. `npm run dev`
7. Check `GET http://localhost:4000/health` and `GET http://localhost:4000/ready`.

## Docker scaffold
See `docs/DEPLOYMENT_READINESS.md`. Copy `.env.deploy.example` to `.env`, replace secrets, then run `docker compose up --build`. This is a deployment scaffold and still requires reviewed database migrations and production hardening.

## Customer authentication (development only)
1. Set `AUTH_TOKEN_SECRET` and `OTP_HASH_SECRET` to two different random secrets, each at least 32 characters.
2. For local development only, set `OTP_DEV_MODE=true` and do not set `NODE_ENV=production`.
3. `POST /api/auth/request-otp` with `{ "phone": "9876543210" }` returns a `devOtp` only in this explicit non-production mode.
4. `POST /api/auth/verify-otp` with `{ "phone": "9876543210", "otp": "123456", "name": "Customer Name" }` returns a bearer token.
5. Send `Authorization: Bearer <accessToken>` to `GET /api/me` and `POST /api/orders`. The order customer ID is taken from the token, not from the request body.

Production note: SMS delivery is not integrated. Docker Compose forces `OTP_DEV_MODE=false`; production OTP requests return HTTP 503 until a real SMS provider adapter and credentials are configured.

## Not production-ready
- Android UI still uses sample/local state and is not wired to API; cart/wishlist are not persistent.
- Production OTP/SMS delivery, seller/admin user sessions and full role-based authorization are not implemented. Customer bearer-token authentication is available for local development only.
- Seller product CRUD, product image storage, payment gateway/webhooks, refunds, stock reservation expiry/release, shipping, tracking, notifications, support, tax/invoice workflows, monitoring, backups, and production deployment are not implemented.
- The seller/admin dashboard screens are previews; their live actions are not connected.
- No APK has been built or device-tested here. No live server or Play Store release exists.

See `docs/AUTH_API.md`, `docs/ADMIN_API.md`, `docs/PHASE_2_SETUP.md`, and `docs/DEPLOYMENT_READINESS.md`.

## v1.1 Android customer OTP connection
- The Android login screen now calls `POST /api/auth/request-otp` and `POST /api/auth/verify-otp` using a background coroutine.
- Android emulator default API URL is `http://10.0.2.2:4000`, configured in `app/src/main/java/com/mamakart/app/MamakartApi.kt`.
- For a physical device or production, change the base URL to your deployed HTTPS API endpoint. Do not expose a development server directly to the internet.
- Development OTP is displayed only when backend `OTP_DEV_MODE=true` and `NODE_ENV` is not `production`. Production SMS delivery is still not configured.
- The access token is not yet persisted or wired to customer-only screens; secure token storage and session restoration are a remaining task.


## v1.2 update
- Customer access token is now stored using AndroidX EncryptedSharedPreferences.
- Added an authenticated `/api/me` client call and automatic local token clearing on HTTP 401.
- Added `docs/SESSION_SECURITY.md` with deployment and security requirements.
- This is source code only; a production APK still requires a configured HTTPS backend and full build/device testing.

## v1.3 update — seller authentication and inventory API
- Added separate approved-seller OTP verification and 24-hour seller access tokens.
- Added seller profile, own-product listing, draft product submission, and own-stock update endpoints.
- Seller endpoints enforce seller-role tokens and product ownership; customer tokens cannot access them.
- Added `docs/SELLER_AUTH_API.md` with request examples and deployment notes.
- SMS OTP remains development-only until an SMS provider is configured. Admin authentication remains server-side via `ADMIN_API_KEY`; never embed it in the Android app.


## v1.4 update – Seller application API connection
- The Android seller onboarding form now submits shop name, owner name, mobile number and city to `POST /api/seller-applications`.
- Network work runs off the main UI thread and displays the API result to the user.
- The backend validates required fields and stores the application with its pending review status.
- Android app version metadata updated to 1.4.0 (versionCode 13).

### Important limitations
- Seller application submission is the only seller flow connected in this update. Seller OTP login, authenticated seller dashboard, admin login and real seller product management are not yet connected.
- `API_BASE_URL` in `MamakartApi.kt` defaults to the Android emulator host `http://10.0.2.2:4000`. For a physical phone, change it to the reachable development server address; for production use HTTPS.
- Cleartext HTTP is enabled for local development only. Disable it and use HTTPS before release.
- This archive is source code, not an APK. Build and test with Android Studio/Gradle and a running backend before distributing.


## v1.5 update — Seller Login

- Added a Seller Login entry to the Account screen.
- Added Android OTP verification against `/api/seller/auth/verify-otp`.
- Seller sessions are issued only for approved seller accounts by the existing backend route.
- Added `docs/SELLER_LOGIN_ANDROID.md` with development setup and production limitations.

**Important:** OTP delivery is still development-only until an SMS provider is configured. This project has not been built into an APK or device-tested in this environment. The Android emulator API URL must be changed for a physical device or deployed server.


## v1.6 seller dashboard connection
- Seller access token is stored separately from the customer session.
- Seller dashboard loads live summary counts and sales from `GET /api/seller/summary`.
- Product management, order management, payouts, SMS provider and production deployment are not yet complete.


## v1.7 Seller order inbox

Added authenticated `GET /api/seller/orders` with pagination and seller-scoped order lines. See `docs/SELLER_ORDER_INBOX.md`. Sellers can view only orders containing their own products; order/payment status changes remain restricted to admin workflows.


## v1.8 Seller product and order screens
- Seller dashboard actions now open Add Product, My Products, and Manage Orders screens.
- Add Product loads active categories and submits a product to the authenticated seller API. New products are created as DRAFT for admin review.
- My Products loads the signed-in seller's own listings and includes a stock increment action.
- Manage Orders loads only the signed-in seller's order lines through the seller-scoped order inbox API.
- Seller API calls use the separate encrypted seller token.

Limitations: order status changes, product images, editing product details, payouts, real SMS OTP, payment processing, production hosting, and Play Store release are not included. Configure API_BASE_URL for your deployed HTTPS backend before using a physical device.


## Admin Console update (v1.9)
- Internal browser admin console: `admin-console/index.html`.
- Admin product listing API: `GET /api/admin/products` with optional status filter.
- Seller application review, product approval, marketplace metrics, and recent orders in one console.
- Setup and security limitations: `docs/ADMIN_CONSOLE.md`.


## v2.0 Admin API security hardening

- Admin endpoints now have an IP-based rate limit (60 requests / 15 minutes).
- Admin API keys shorter than 32 characters are rejected.
- Key comparison uses constant-time comparison.
- See `docs/ADMIN_SECURITY_HARDENING.md` for deployment requirements and verification steps.

This remains an MVP shared-key admin control. It is not a substitute for individual admin accounts, MFA, audit logging, HTTPS deployment, and access restrictions.


## v2.1 database and deployment reliability update

- Added the missing Product ↔ OrderItem Prisma relation used by seller order inbox queries.
- Docker API startup now applies the Prisma schema before starting the server (initial deployment convenience).
- Added an API container health check against `/ready`, which verifies PostgreSQL connectivity.
- Added Prisma schema validation and push scripts.

For production schema evolution after the initial setup, use versioned Prisma migrations and review each migration before deployment. Do not use development OTP mode in production.

## v2.2 update — automated build pipeline
- Added GitHub Actions CI for backend TypeScript compilation and Prisma schema validation.
- Added an Android debug APK build job using Gradle 8.9 and Java 17; the APK is uploaded as a workflow artifact when the workflow succeeds.
- Added `.gitignore` rules for local secrets, build output, Gradle state and signing keys.
- Updated Android version metadata to 2.2.0 (versionCode 22).

### Run the build pipeline
1. Put this project in a GitHub repository and push to `main` or `master`.
2. Open the repository's Actions tab and run or inspect **MAMAKART CI**.
3. After a successful run, download `mamakart-debug-apk` from the workflow artifacts.

This workflow creates a **debug APK**, not a Play Store release. A signed release still requires a protected Android keystore and release signing configuration. CI has been authored in this project but has not run from this workspace; its result must be checked in GitHub Actions.


## v2.3 Android release-safety update
- API base URL is now supplied through the Gradle property `MAMAKART_API_BASE_URL` and generated into `BuildConfig`, rather than being hard-coded in the API client.
- Debug builds allow cleartext HTTP for emulator-only local development; release builds disable cleartext traffic.
- Android app backup is disabled to reduce the risk of copying encrypted session preference data to another device.
- Release build enables code/resource shrinking and includes a small ProGuard rules file.
- CI now runs Android debug lint before building the debug APK.

For a production release build, pass a real HTTPS endpoint, for example `gradle :app:assembleRelease -PMAMAKART_API_BASE_URL=https://api.example.com`. A signed release still requires a protected keystore and signing configuration. This change has not been built with Android SDK in this workspace; verify the CI result before distributing.


## v2.4 Android CI reliability update
- CI now explicitly installs/configures the Android SDK and Android 35 platform/build tools before running Gradle.
- Android lint HTML report is uploaded even when a later workflow step fails, making build problems easier to diagnose.
- Debug APK artifact remains available only after a successful build.
- This is a workflow configuration improvement; it has not been executed on GitHub from this workspace.

## Quick start (Hindi)
1. ZIP extract karke poora `MAMAKART_Android_Starter` folder GitHub repository mein upload karein.
2. GitHub repository ke **Actions** tab mein **MAMAKART CI** workflow kholein.
3. **Run workflow** dabayein, ya `main` branch par code push karein.
4. Build successful ho to `mamakart-debug-apk` artifact download karein.
5. Lint/build fail ho to `mamakart-android-lint-report` artifact aur workflow log share karein; uske basis par error fix kiya ja sakta hai.

Debug APK sirf testing ke liye hai. Public release ke liye HTTPS API, signed release keystore, privacy policy, Play Console setup, payment/SMS provider credentials, security review aur real-device testing abhi zaroori hain.


## v2.5 OTP security separation
- Customer and seller OTP requests now use separate endpoints and purpose-scoped OTP challenges.
- Seller login no longer requests a customer-purpose OTP.
- Each verification endpoint only accepts its matching challenge purpose.
- Apply the Prisma schema change before deploying (`npm run prisma:push` for initial MVP setup; use reviewed versioned migrations for production).
