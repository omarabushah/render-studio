# Render Studio

**AI-powered architectural visualization for architects and designers.** Upload a sketch, massing model or photo, and Render Studio turns it into a photorealistic render, then composes a presentation board ready for a jury. Usage is metered through a credit system backed by real subscription billing.

> Next.js 16 · React 19 · TypeScript · Prisma + PostgreSQL · NextAuth · next-intl · Replicate · sharp · Upstash Redis · Tailwind CSS 4

---

## Visual Preview

**Render Studio workspace.** Project DNA presets (material palette, lighting, camera angle), the creativity slider and live credit balance sit beside the HD render canvas.

![Render Studio workspace showing Project DNA presets, creativity slider and an HD top-down interior render](docs/images/studio-workspace.jpeg)

**Presentation board export.** The finished render is staged with a project title, architect name and DNA material palette before the server composes the board PNG.

![Export Presentation Board dialog with render preview and project title, architect and material palette fields](docs/images/presentation-board.jpeg)

---

## Highlights

| | |
|---|---|
| **Centralized edge routing** | One `src/proxy.ts` handles locale negotiation, authentication and API protection for the whole app. |
| **Lock-free credit billing** | A two-phase check-and-deduct flow commits the debit *before* the AI call, so no database lock is held while a render runs (which can take minutes). Failed renders are refunded automatically. |
| **Presentation board compositor** | Server-side `sharp` + SVG pipeline that mats a render and adds a typeset title plate, entirely in memory. |
| **Four languages, including RTL** | English, Arabic, Hebrew and Russian, with automatic `dir="rtl"` for Arabic and Hebrew. |
| **Production billing** | Tranzila recurring subscriptions and PayPal Checkout, with idempotent webhooks and HMAC-verified handshakes. |
| **Project DNA** | Saved material, lighting and camera presets are injected into every prompt for a consistent look across a project. |

---

## Architecture

```mermaid
flowchart LR
    Browser -->|every request| Proxy["src/proxy.ts<br/>next-intl + NextAuth"]
    Proxy --> Pages["src/app/[locale]/*<br/>thin route shells"]
    Pages --> Features["src/features/*<br/>feature modules"]
    Features --> Ctx["CreditContext<br/>optimistic UI state"]
    Ctx -->|POST| API["src/app/api/*<br/>+ server actions"]
    API --> Lib["src/lib/*<br/>billing · render · export · security"]
    Lib --> DB[(PostgreSQL<br/>Prisma)]
    Lib --> Replicate[[Replicate AI]]
    Lib --> Redis[[Upstash Redis<br/>rate limits]]
    Tranzila[[Tranzila / PayPal]] -->|webhooks| API
```

### Stack

| Layer | Technology |
|---|---|
| Framework | **Next.js 16.2** (App Router, Server Actions, `proxy.ts`), **React 19.2** |
| Language | TypeScript (strict) |
| Data | **Prisma 5** on PostgreSQL, 4 versioned migrations |
| Auth | NextAuth v4 with the Prisma adapter (Google, GitHub, dev credentials), JWT sessions, role-based access (`user` / `support` / `admin`) |
| i18n | next-intl 4, `localePrefix: 'as-needed'` |
| AI | Replicate (default `flux-kontext-pro` for img2img, a LLaVA vision model for plan analysis) |
| Imaging | sharp (server-side compositing) |
| Payments | Tranzila (recurring standing orders), PayPal Checkout |
| Security | Upstash Redis sliding-window rate limits, production config guards, sanitized public errors |
| UI | Tailwind CSS 4, shadcn/ui on Base UI, Framer Motion, lucide icons |

### Project layout

```
prisma/
  schema.prisma          # Auth, billing, render history, DNA presets
  migrations/
src/
  proxy.ts               # Central routing: i18n + auth + API protection
  app/
    [locale]/            # Localized route shells (render-studio, my-projects, checkout, …)
    api/                 # Route handlers: render, credits, billing, webhook, export-board, auth
    actions/             # Server Actions: render pipeline, vision analysis, DNA, payments
  features/              # Self-contained feature modules (UI and client logic)
    render-studio/       # Main studio, DNA panel, export modal
    my-projects/         # Render history grid
    floor-plan/ concept-generator/ inspiration-hub/   # Scaffolded
  context/
    CreditContext.tsx    # Client credit state with optimistic updates
  lib/
    billing/             # Check-and-deduct, refills, tiers, webhook idempotency
    render/              # Three-phase render pipeline, history, DNA injection
    export/              # Presentation board compositor
    security/            # Rate limiting, production guards
    auth/ tranzila/ paypal/ replicate/ vision/
  i18n/                  # Routing, locale config, RTL helpers
messages/                # en · ar · he · ru translation catalogs
scripts/                 # Env audit, webhook simulator, rate-limit probe, data migration
```

Routes under `src/app` stay thin. Each page renders a component from `src/features`, and all business logic lives in `src/lib`, which is marked `server-only` where it applies. Handlers and server actions are kept small and the domain logic stays testable in isolation.

---

## Deep dives

### 1. Centralized routing: `src/proxy.ts`

Next.js 16 replaces `middleware.ts` with `proxy.ts`. Render Studio uses that single entry point to combine two concerns that are often split across the app:

1. **Locale negotiation.** The `next-intl` middleware resolves the locale from the URL prefix, cookie or `Accept-Language` header.
2. **Access control.** The NextAuth `withAuth` wrapper sets an access policy for each request:
   - `/api/webhook/*` and `/api/auth/*` are public, since payment providers and OAuth callbacks have to reach them.
   - Any other `/api/*` route requires a valid session token.
   - App segments listed in `lib/auth/protected-routes.ts` (`render-studio`, `checkout`, `my-projects`, …) require sign-in on every locale prefix.
   - All other routes are public.

The protected-route list is generated from `routing.locales`, so adding a language never leaves a hole in access control. Server-side checks (`requireUserId`, RBAC helpers) back up the proxy as defense in depth.

### 2. Lock-free credit billing (two-phase check-and-deduct)

A render can run for a minute or more. Holding a database transaction open that long would quickly exhaust the connection pool. The pipeline (`lib/render/pipeline.ts` + `lib/billing/consume-credits.ts`) therefore splits the work so that **no lock is ever held across the AI call**:

```
 Phase 1 — Prepare (no transaction)
   provision billing account → apply rolling free-tier refill → pre-flight balance check
           │  fail fast with 402 if clearly insufficient
           ▼
 Phase 2 — Commit debit (one atomic conditional UPDATE)
   SET consumed = consumed + cost WHERE consumed + cost <= creditsPoolLimit
           ▼
 Generate (Replicate, seconds to minutes, DB connection released)
           │
     ┌─────┴──────┐
  success      failure
     │            │
 persist       compensating refund (atomic decrement, floored at 0)
 history       + persist failed history row
```

- **Fail fast.** Slow, conditional work such as provisioning and refills runs *outside* the critical section, which is a single SQL statement.
- **No overspend under concurrency.** The balance check and the debit are one conditional `UPDATE`. PostgreSQL serializes concurrent debits on the row and re-checks the `WHERE` clause against the latest value, so parallel requests can't push usage past the pool limit.
- **Commit first, compensate on failure.** Credits are debited before generation and refunded if it fails, in the style of a saga. Users never pay for a failed render, and a crash mid-generation can never hand out a free one.
- **Optimistic client.** `CreditContext.tsx` deducts locally right away (`OPTIMISTIC_CONSUME`), then either reconciles with the authoritative server balance or rolls back (`ROLLBACK_CONSUME`). After checkout it polls `/api/billing/sync` (HTTP `202` = webhook not yet processed) until the new tier lands.
- **Audit ledger.** Every debit and refund appends a `credit_transactions` row in the *same* SQL statement (a data-modifying CTE): `cost` is positive for debits and negative for refunds, holding the amount actually returned, and `metadata` records the source and reason. A balance change can never be committed without its ledger entry.
- **Idempotent webhooks.** Each payment event is claimed by inserting its ID into `processed_webhook_events`. A unique-key violation (`P2002`) means the event was already handled, so retries and races are safe without a distributed lock.

### 3. Presentation board compositor

`POST /api/export-board` → `lib/export/presentation-board.ts`

Turns a finished render into a board ready for a jury, entirely in memory with `sharp`:

- A 5% zinc matting frame sized to the render's longest edge.
- An adaptive title plate (9% of the longest edge, clamped to 80–140 px) built as an SVG with the project title, architect, aspect ratio, DNA material palette and date. All text is XML-escaped.
- Output is a single lossless PNG, and the source render is never modified.
- The route enforces authentication and a per-user rate limit (30 exports/hour). It only fetches from Replicate's delivery CDN (`replicate.delivery` and its subdomains) over HTTPS on the default port, with no embedded credentials and no redirects, so it can't be pointed at internal or arbitrary hosts. It also applies an image MIME allowlist, a 20 MB cap (checked against `Content-Length` before download), a 20 s fetch timeout and field length limits.

### 4. Multi-language support

- Four locales: **English, Arabic, Hebrew, Russian** (`src/i18n/routing.ts`).
- `as-needed` prefixing keeps English URLs clean (`/render-studio`), while other locales are prefixed (`/he/render-studio`).
- The root layout sets `<html dir>` from `isRTL(locale)`, so Arabic and Hebrew render right to left.
- Translation catalogs live in `messages/*.json` and are kept at key parity across all four languages.

### 5. Render pipeline and Project DNA

- Image validation (JPEG/PNG/WebP, ≤10 MB) runs before any credits are spent.
- Model-aware parameter mapping: the creativity slider maps to `prompt_strength` on SDXL-family models and to prompt directives on `flux-kontext`, which rejects unknown inputs. Aspect ratio becomes an enum on one model family and width/height buckets on another. Unknown models get no extra parameters, so changing the deployment model can't trigger 422 errors.
- **Project DNA:** the user's saved material, lighting and camera preset is prepended as a mandatory-context block. If it can't be loaded, the render continues without it.
- **Vision pre-analysis:** an optional LLaVA pass extracts room labels and dimensions from floor-plan images.
- Every generation, successful or not, is recorded in `RenderHistory` and shown on the **My Projects** dashboard.

---

## Getting started

**Prerequisites:** Node.js 20+, a PostgreSQL database and a Replicate API token.

```bash
npm install                 # also runs `prisma generate`
cp .env.example .env.local  # fill in DATABASE_URL, AUTH_SECRET, REPLICATE_API_TOKEN at minimum
npm run verify:env          # anonymized audit + DB connectivity check
npm run db:migrate          # apply Prisma migrations
npm run dev                 # http://localhost:3000
```

For local sign-in without OAuth, set `DEV_AUTH_EMAIL` and `DEV_AUTH_PASSWORD`. The production guard refuses to boot if these are set in production.

### Useful scripts

| Script | Purpose |
|---|---|
| `npm run verify:env` | Audits required environment variables and tests the PostgreSQL connection |
| `npm run test:webhook` | Simulates Tranzila webhooks. Variants: `:renewal`, `:race` (concurrent delivery) and `:spoof` (forged signature) |
| `npm run test:rate-limit` | Probes the API rate limiter |
| `npm run db:migrate-json` | One-time migration of legacy JSON billing data to PostgreSQL |

See [`.env.example`](.env.example) for the full list of environment variables, and [`docs/`](docs) for the billing migration and deployment notes.

---

## Implementation status

**Core platform**
- [x] Next.js 16 App Router with centralized `proxy.ts` routing
- [x] NextAuth with Google and GitHub OAuth, dev credentials, JWT sessions, RBAC roles
- [x] Prisma schema and versioned PostgreSQL migrations
- [x] Production config guards and Redis-backed rate limiting
- [x] Environment audit tooling (`verify:env`)

**Rendering**
- [x] Render Studio: upload, style and room selection, creativity slider, aspect ratio, HD toggle, style reference
- [x] Three-phase render pipeline with automatic refunds
- [x] Project DNA presets (one per user)
- [x] Vision pre-analysis of floor-plan images
- [x] Render history and My Projects dashboard
- [x] Presentation board export, rate-limited, with a Replicate CDN host allowlist (SSRF-hardened)

**Billing**
- [x] Two-phase credit check-and-deduct (atomic conditional debit, atomic refund) with an optimistic client
- [x] `CreditTransaction` audit ledger, written in the same SQL statement as each debit and refund
- [x] Tiered subscriptions with a rolling free-tier refill
- [x] Tranzila recurring payments with idempotent, HMAC-verified webhooks
- [x] PayPal Checkout (sandbox and live)
- [x] Self-serve subscription cancellation
- [x] Legacy anonymous-account → OAuth migration path

**In progress / planned**
- [ ] Floor Plan Assistant, Concept Generator and Inspiration Hub (routes, auth and credit costs are wired; the UI is still a scaffold)
- [ ] Full i18n coverage: the navigation, home and credit UI are translated, but the feature pages still have English strings
- [ ] Per-project DNA presets (needs a `Project` entity)
- [ ] Automated test suite (unit tests for billing and pipeline, E2E for checkout) and CI
- [ ] Remove the legacy JSON billing helpers (`lib/billing/file-lock.ts`) once migration is complete

---

## License

Private. All rights reserved.
