# Android customer OTP API connection (v1.1)

## Emulator setup
1. Start PostgreSQL and the API using the backend setup instructions.
2. Configure `DATABASE_URL`, `AUTH_TOKEN_SECRET` (at least 32 characters), `OTP_HASH_SECRET` (at least 32 characters), and `OTP_DEV_MODE=true` in a local, non-production backend environment.
3. Run Prisma generation/migrations and start the API on port 4000.
4. Run the Android app in an emulator. `10.0.2.2` maps to the host machine from the Android emulator.
5. Open Account > Sign in. Request OTP, then enter the development OTP returned by the API.

## Physical device / deployment
Edit `API_BASE_URL` in `MamakartApi.kt` to the API's HTTPS origin. Do not use the emulator address on a physical phone. Do not use cleartext HTTP for production; disable `usesCleartextTraffic` after switching to HTTPS.

## Current limitations
- Development OTP only; no SMS provider is configured.
- The login screen verifies the OTP but does not yet persist the returned access token or restore sessions after app restart.
- Seller login, seller application submission, admin login, live catalogue, cart persistence, payment and delivery are not connected in this version.
- Never enable `OTP_DEV_MODE` in production.
