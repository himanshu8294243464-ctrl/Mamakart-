# Deployment foundation (v0.9)

## Added
- Multi-stage Dockerfile for the TypeScript API.
- Docker Compose PostgreSQL + API services with a persistent database volume.
- `/health` process liveness endpoint and `/ready` PostgreSQL readiness endpoint.
- Deployment environment example.

## Local container setup
1. Install Docker Engine and the Compose plugin.
2. Copy `.env.deploy.example` to `.env`.
3. Replace both example secrets with unique random values; do not commit `.env`.
4. Start services with `docker compose up --build`.
5. Apply the Prisma schema from the backend folder using the same DATABASE_URL: `npx prisma db push` (development/bootstrap only). For production, create and review Prisma migrations, then run `prisma migrate deploy`.
6. Check `http://localhost:4000/health` and `http://localhost:4000/ready`.

## Important production blockers
This compose file is a deployment scaffold, not a production launch. Before public traffic: use managed secrets/TLS/reverse proxy, backups and restore tests, database migrations, monitoring, request logging, strict CORS, authenticated customer/seller/admin sessions, authorization tests, OTP provider, payment gateway and verified webhooks, stock reservation expiry/release, privacy policy/terms, tax and invoice workflows, shipping integrations, security review, and load/device testing. Do not expose the API directly to the public internet without these controls.


## v2.1 deployment notes

The API container now runs `prisma db push --skip-generate` before launching the server. This is intended to initialize a new database for the current MVP. Before a production launch with real customer data, replace schema-push deployment with reviewed, versioned Prisma migrations and a tested backup/restore procedure. The API health check calls `/ready`; a healthy result means PostgreSQL is reachable.
