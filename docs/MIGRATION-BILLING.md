# Billing migration: JSON → PostgreSQL

## Schema overview

| Table | Purpose |
|-------|---------|
| `users` | Auth.js accounts (OAuth / dev credentials) |
| `accounts`, `sessions`, `verification_tokens` | Auth.js adapter |
| `billing_accounts` | Subscription tier, credits, Tranzila STO id |
| `credit_transactions` | Audit trail (future use) |
| `pending_transactions` | Checkout `myid` + handshake binding |
| `processed_webhook_events` | Webhook idempotency (unique `id`) |

## Migration steps

1. **Provision Postgres** (Neon, Supabase, RDS, or local Docker).

2. **Configure `.env.local`:**
   ```env
   DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/renderx
   AUTH_SECRET=<openssl rand -base64 32>
   AUTH_GOOGLE_ID=...
   AUTH_GOOGLE_SECRET=...
   # Or for local dev:
   DEV_AUTH_EMAIL=you@example.com
   DEV_AUTH_PASSWORD=your-dev-password
   ```

3. **Apply schema:**
   ```bash
   npx prisma migrate dev --name init
   npx prisma generate
   ```

4. **Import legacy JSON** (if `.data/billing/` exists):
   ```bash
   npm run db:migrate-json
   ```

5. **Verify:**
   ```bash
   npm run dev
   npm run test:webhook
   ```

## Identity mapping

- Legacy anonymous UUIDs become `users.id` with email `migrated+<uuid>@legacy.renderx.local`.
- New sign-ins via Google/GitHub receive a new Auth.js user id; billing is created on first API use.
- To preserve legacy credits after OAuth sign-in, manually merge billing rows or sign in with `DEV_AUTH` using a pre-seeded user id.

## Webhook pipeline

Unchanged logically:

- `/api/webhook` does **not** use session auth (Tranzila secret only).
- Grants write to `billing_accounts` by `pending_transactions.userId` (Auth user id at checkout).
- `beginTranzilaCheckout` requires an authenticated session so `userId` in pending rows matches JWT `sub`.
