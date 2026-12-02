# Batch 5 — Protected routes, legacy linking, Redis rate limits

## 1. Auth-gated feature pages

**Protected UI routes** (middleware + server redirect):

- `/[locale]/render-studio`
- `/[locale]/floor-plan`
- `/[locale]/concept-generator`
- `/[locale]/inspiration-hub`
- `/[locale]/checkout` (existing)
- `/[locale]/account`

**Protected API routes** (middleware, except webhook/auth):

- `/api/render`, `/api/credits/*`, `/api/billing/*`, `/api/account/*`

**Public:**

- `/api/webhook` (Tranzila secret)
- `/api/auth/*`
- Marketing home `/[locale]`

## 2. Legacy billing link

After JSON → Postgres migration, OAuth users get a **new** user id. To recover old credits:

1. Note your legacy UUID from `npm run db:migrate-json` output.
2. Sign in with Google/GitHub/dev credentials.
3. Open `/[locale]/account`.
4. Paste legacy UUID → **Link legacy billing**.

API: `POST /api/account/link-legacy` `{ "legacyUserId": "<uuid>" }` (session required).

## 3. Redis rate limits

Set Upstash credentials:

```env
UPSTASH_REDIS_REST_URL=https://...
UPSTASH_REDIS_REST_TOKEN=...
```

When configured, all scopes in `src/lib/security/limits.ts` use Upstash sliding windows. Otherwise the in-memory fallback remains (single-node only).

## Schema migration

```bash
npx prisma migrate dev --name legacy_billing_link
```
