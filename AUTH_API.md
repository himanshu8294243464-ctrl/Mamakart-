# Customer authentication API (v1.0)

All requests and responses use JSON. Customer access tokens expire after 7 days.

## Request OTP (local development only)
`POST /api/auth/request-otp`

Body: `{ "phone": "9876543210" }`

Requires `OTP_DEV_MODE=true`, `NODE_ENV` not equal to `production`, and `OTP_HASH_SECRET` with at least 32 characters. The response includes `devOtp` strictly for local testing. This is not an SMS delivery service.

## Verify OTP
`POST /api/auth/verify-otp`

Body: `{ "phone": "9876543210", "otp": "123456", "name": "Customer Name" }`

Returns `{ accessToken, tokenType, expiresInSeconds, customer }`. OTP expires after five minutes and has a maximum of five verification attempts. Challenges are single-use.

## Current customer
`GET /api/me` with `Authorization: Bearer <accessToken>`.

## Create order
`POST /api/orders` requires the same bearer token. The API derives `customerId` from the token; clients must send only `addressId` and `items`. The address must belong to the authenticated customer.

## Production requirement
The project intentionally refuses OTP requests in production until an SMS provider is integrated. Never enable `OTP_DEV_MODE` in production, never return OTPs in API responses in production, and use unique secrets from a secure secret manager. Seller and admin sessions are separate future work; the admin API currently uses its server-side admin key and must never be embedded in the Android app.
