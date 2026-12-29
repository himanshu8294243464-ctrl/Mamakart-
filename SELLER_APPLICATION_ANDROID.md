# Android Seller Application API Connection (v1.4)

The “Become a Seller” form in the Android app now calls `POST /api/seller-applications`.

Request JSON:
```json
{
  "shopName": "Example Store",
  "ownerName": "Store Owner",
  "phone": "9876543210",
  "city": "Patna"
}
```

The backend validates the fields and returns an application id, status and message. The app submits the request on an IO coroutine and shows the response. A successful submission returns the user to the home screen.

## Local setup
1. Start PostgreSQL and the backend using the project setup instructions.
2. Ensure the API is reachable on port 4000.
3. Android emulator: keep `http://10.0.2.2:4000` in `MamakartApi.kt`.
4. Physical device: replace it with the development machine's LAN address.
5. Submit the seller form and verify a pending application in the database/admin API.

Do not use plain HTTP or development configuration in production. This form is not seller authentication and does not grant seller dashboard access.
