# MAMAKART Admin Console (internal MVP)

A lightweight browser-based admin console is provided at `admin-console/index.html`.

## Features
- Connects to the backend using the configured `ADMIN_API_KEY`.
- Shows marketplace summary metrics.
- Lists seller applications and supports approve/reject.
- Lists products by status and supports activate/pause/reject.
- Shows recent orders.

## Run safely
1. Configure `ADMIN_API_KEY` on the backend with a long random secret. Never put it in the Android app or source code.
2. Deploy the API behind HTTPS. Configure `CORS_ORIGIN` to the exact admin-console origin if hosting the HTML separately.
3. Open `admin-console/index.html` in a browser, enter the API URL and key, then connect. The key is held only in page memory and cleared by Disconnect; do not use a shared/public device.
4. Restrict access to the admin console using a VPN, IP allowlist, or authenticated reverse proxy before production use.

This is an internal MVP console, not a complete production admin system. It uses a shared API key, has no individual admin accounts, MFA, audit log, or role-based permissions. Add those before public production launch.
