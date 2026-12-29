# Seller Order Inbox API

`GET /api/seller/orders?page=1&limit=20`

Requires an approved seller bearer token. Returns paginated orders that contain at least one product owned by the authenticated seller. Each returned order contains only that seller’s own order lines, plus customer contact details and the delivery address needed to fulfil the order.

The endpoint does not permit sellers to change payment or order status. Status transitions remain under the controlled admin workflow until seller fulfilment permissions and audit logging are implemented.

Example response shape:

```json
{
  "items": [{
    "id": "order-id",
    "status": "PAID",
    "items": [{ "productId": "product-id", "quantity": 1, "product": { "name": "Sample item" } }],
    "customer": { "name": "Customer", "phone": "9999999999" },
    "address": {}
  }],
  "page": 1, "limit": 20, "total": 1, "pages": 1
}
```

Do not expose this endpoint without HTTPS in production. Customer phone and delivery address are personal data and should only be shown to the seller for orders containing that seller’s products.
