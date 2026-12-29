# Seller dashboard API connection

The Android seller dashboard now calls `GET /api/seller/summary` with the seller bearer token.
The response contains product count, active products, pending review products, distinct orders and sales in paise.
Seller tokens are stored separately from customer tokens in encrypted preferences.

Before testing, approve a seller application in the admin workflow, configure development OTP only for non-production, run migrations and start the API. Set the API base URL in `MamakartApi.kt` for the emulator or physical device.

This is a dashboard summary only. Add-product, product-list, order-management, payouts and production SMS delivery remain separate work.
