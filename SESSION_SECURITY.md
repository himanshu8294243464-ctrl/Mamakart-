# Android customer session handling (v1.2)

- The customer access token returned by `/api/auth/verify-otp` is saved with AndroidX EncryptedSharedPreferences (AES-256-GCM values; AES-256-SIV keys).
- `MamakartApi.getProfile(context)` calls `/api/me` using `Authorization: Bearer <token>`.
- A 401 response clears the stored token. `AuthSession.clear(context)` supports explicit sign-out.
- Tokens are not logged or displayed in the UI.

## Important deployment requirements

1. Configure a real HTTPS API endpoint before installing on a physical device. The current API URL is the Android emulator host `10.0.2.2`.
2. Do not enable cleartext HTTP in production. Configure TLS and disable `usesCleartextTraffic`.
3. Use a real SMS OTP provider; development OTP mode must remain disabled in production.
4. Build and test on a physical device before release.
