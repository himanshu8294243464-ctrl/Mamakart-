# Seller login on Android (v1.5)

The Account tab now includes a Seller Login screen. It requests a one-time code using the shared `/api/auth/request-otp` endpoint and verifies it with `/api/seller/auth/verify-otp`. The backend issues a SELLER-scoped signed token only when the seller record exists and has `APPROVED` status.

## Development test

1. Start PostgreSQL and the backend using the setup instructions in `README.md`.
2. Configure `AUTH_TOKEN_SECRET` and `OTP_HASH_SECRET` with random values of at least 32 characters.
3. Set `OTP_DEV_MODE=true` only while `NODE_ENV` is not `production`.
4. Request an OTP from the Seller Login screen. In development mode, the API response displays the development OTP in the app.
5. Verify the OTP using a phone number belonging to an approved seller.

The current Android API base URL (`http://10.0.2.2:4000`) is for the Android emulator only. A physical device needs a reachable development server URL; production must use HTTPS.

## Remaining work

- Connect an SMS provider before production; development OTP must remain disabled in production.
- Add seller-specific profile and product-management screens backed by the seller APIs.
- Add role-aware session restoration and logout UX.
- Build and test the APK on emulator and physical Android devices.
