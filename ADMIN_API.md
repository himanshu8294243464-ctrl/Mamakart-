# MAMAKART Admin API (v0.6)

All admin endpoints require the `x-admin-key` HTTP header. Set a long random `ADMIN_API_KEY` in the backend environment. If it is missing, admin routes return `503`. Never put this key in the Android app or expose it to customers/sellers; call admin endpoints only from a trusted server-side admin panel.

## Routes

- `GET /api/admin/seller-applications` — list applications for review.
- `POST /api/admin/seller-applications/:id/decision` — JSON body `{ "decision": "APPROVED" }` or `{ "decision": "REJECTED" }`. Approval creates the Seller record and marks the application approved in one database transaction. Duplicate seller phone numbers return `409`.
- `POST /api/admin/categories` — JSON body `{ "name": "Electronics", "slug": "electronics" }`.
- `PATCH /api/admin/products/:id/status` — JSON body `{ "status": "ACTIVE" }`, `PAUSED`, or `REJECTED`.

## Example

```bash
curl -H "x-admin-key: $ADMIN_API_KEY" http://localhost:4000/api/admin/seller-applications

curl -X POST -H "content-type: application/json" \
  -H "x-admin-key: $ADMIN_API_KEY" \
  -d '{"decision":"APPROVED"}' \
  http://localhost:4000/api/admin/seller-applications/SELLER_APPLICATION_ID/decision
```

## Important security boundary

This is an admin API foundation, not a complete identity system. Do not treat a client-supplied seller/customer ID as authentication. Before public launch, add OTP verification, short-lived signed sessions, role-based authorization for every seller/customer route, audit logs, HTTPS, secrets management, payment-provider signature verification, and automated tests. Keep admin credentials on the server only.

## Admin order operations (v0.7)
All routes below require `x-admin-key` and a configured `ADMIN_API_KEY`.

- `GET /api/admin/summary` — customer, seller, product, order and paid-order-value counts. Monetary values are in paise.
- `GET /api/admin/orders?page=1&limit=25&status=PAID` — paginated orders with customer, address and line items. `status` is optional.
- `PATCH /api/admin/orders/:id/status` with `{ "status": "PROCESSING" }` — advances an order through allowed fulfilment transitions. Allowed next steps: `PAID -> PROCESSING/CANCELLED`, `PROCESSING -> SHIPPED/CANCELLED`, `SHIPPED -> DELIVERED`; unpaid orders may only be cancelled. Payment confirmation/refunds must be performed by verified payment gateway webhooks, not this endpoint.

These endpoints are backend APIs, not a finished graphical admin dashboard. Do not expose the admin key in the Android app; keep it server-side.
