# MAMAKART Admin API Security Hardening (v2.0)

This update strengthens the existing shared-key admin API. It does not replace a full admin identity system.

## Changes
- Admin endpoints are rate-limited to 60 requests per IP per 15 minutes.
- `ADMIN_API_KEY` must be at least 32 characters; otherwise admin endpoints return `503`.
- Admin key comparison uses Node's constant-time `timingSafeEqual` after checking equal byte lengths.
- The admin key remains server-side. Do not embed it in the Android APK or public web assets.

## Deployment requirements
1. Generate a unique random key with at least 32 characters and store it only in the server environment.
2. Serve the admin console and API over HTTPS.
3. Restrict admin-console access using a VPN, IP allowlist, or identity-aware proxy.
4. Rotate the key immediately if it is exposed; restart the API after rotation.
5. Use separate named admin accounts and MFA before allowing multiple staff members to operate the marketplace. The shared key is an interim MVP control, not a production staff identity system.

## Verification
- Missing/short key: admin endpoints should return `503`.
- Wrong key: admin endpoints should return `401`.
- Correct key: authorized admin API request should proceed.
- More than 60 requests from one IP within 15 minutes: subsequent requests should receive `429`.

These checks are documented expectations; they have not been executed against a deployed server in this environment.
