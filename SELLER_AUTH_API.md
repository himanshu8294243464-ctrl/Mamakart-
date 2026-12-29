# Seller authentication and inventory API (v1.3)

Seller access is separate from customer access. A seller must first have an approved `Seller` record. Seller application submission does not grant seller access.

## OTP flow
1. Request an OTP using the existing `POST /api/auth/request-otp` endpoint with `{ "phone": "9876543210" }`. This endpoint is development-only until an SMS provider is configured.
2. Verify using `POST /api/seller/auth/verify-otp` with `{ "phone": "9876543210", "otp": "123456" }`.
3. On success, store `accessToken` using Android encrypted storage. Seller tokens expire after 24 hours.
4. Send `Authorization: Bearer <accessToken>` to seller endpoints.

## Endpoints
- `GET /api/seller/me` — current approved seller profile.
- `GET /api/seller/products` — only the authenticated seller's products.
- `POST /api/seller/products` — submits a product as `DRAFT` for admin review.
- `PATCH /api/seller/products/:id/stock` — updates stock only for a product owned by the authenticated seller.

Example product body:

```json
{
  "categoryId": "category_id",
  "name": "Cotton T-Shirt",
  "description": "Regular fit cotton T-shirt",
  "pricePaise": 49900,
  "stock": 25
}
```

Prices are integer paise (₹499.00 = 49900). New products are always `DRAFT`; only an administrator can activate them. A customer token is rejected by seller routes and a seller token is rejected by customer routes.

## Important deployment notes
- Configure `AUTH_TOKEN_SECRET` and `OTP_HASH_SECRET` as random secrets of at least 32 characters.
- Keep `OTP_DEV_MODE=false` in production and configure an SMS provider before enabling OTP login.
- Admin access remains protected separately by `ADMIN_API_KEY`; do not expose it in the Android app.
- Use HTTPS in production. Add audit logging and automated tests before public launch.


## OTP purpose separation (v2.5)

Seller login requests OTP through `POST /api/seller/auth/request-otp`; customer login uses `POST /api/auth/request-otp`. OTP challenges carry a `purpose` (`SELLER` or `CUSTOMER`), and each verification endpoint only accepts its matching purpose. This prevents a challenge issued for one account flow from being replayed in the other. Apply the Prisma schema update (`npx prisma db push` for this starter, or create and review a versioned migration for production) before running the updated API.
