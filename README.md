# ARZEN WATCH (working name)

Watch store for Morocco, started from the ARZEN PARFUMS code: public store, back office, boutique POS, inventory, orders, delivery and cash on
delivery, loyalty, referral, partners, marketing and AI assistant. Its own design, database and server. Nothing here is deployed to the perfume store, and
this code must never be merged into the perfume store's `main`.

What changed for watches: product types and details (`src/lib/specs.ts`, migration 0023), design (`src/app/watch.css`, `src/components/watch`), home page,
categories, texts in Arabic, French and English, the «اسألنا» assistant (`src/lib/ask`). The documents below were written for the perfume store: the shared
modules still work as they describe; perfume-only parts (notes, decants, scent quiz) are gone from the site.

- Spec (binding): [`docs/spec/ARZEN_OS_CLAUDE.md`](docs/spec/ARZEN_OS_CLAUDE.md)
- Requirement-by-requirement status: [`docs/IMPLEMENTATION_STATUS.md`](docs/IMPLEMENTATION_STATUS.md)
- Acceptance tests E01–E16: [`docs/ACCEPTANCE_REPORT.md`](docs/ACCEPTANCE_REPORT.md)
- Architecture decisions: [`docs/ADR.md`](docs/ADR.md)
- Owner guide (Darija/Arabic): [`docs/OWNER_GUIDE.md`](docs/OWNER_GUIDE.md)
- What the owner must provide: [`docs/OWNER_SETTINGS.md`](docs/OWNER_SETTINGS.md)

## Stack

Next.js 16 (App Router, React 19, TypeScript) · PostgreSQL 16 (`postgres` driver, plain SQL migrations) · zod · argon2 · TOTP MFA ·
sanitize-html · qrcode · Anthropic SDK (optional, owner key) · vitest · Playwright. Money is stored as integer centimes of MAD; time zone Africa/Casablanca.

## Layout

```
db/migrations/           0001…0007 forward SQL, db/migrations/down/ rollback for each
src/server/<domain>/     one module per domain: catalog, pricing, inventory, orders, pos, lab, discovery, purchasing, customers,
                         loyalty, referral, partners, shipping, payments, finance, reports, cms, messaging, social, ai, analytics, ops …
src/server/http/routes.ts  the single API route table: 'METHOD path' → { who, schema (zod), run }
src/app/api/[...path]    serves the route table (CSRF, sessions, rate limits, idempotency)
src/app/(store)          public store (RTL Arabic first, French)
src/app/admin            back-office;  src/app/pos  till;  src/app/partner  partner portal
scripts/                 migrate, seed-staging, create-owner, worker, backup, restore, traceability
tests/                   unit + integration (E01–E16, security, back-office, worker)
e2e/                     browser tests (desktop + mobile)
```

## Run it

Requirements: Node 22, PostgreSQL 16, `pg_dump`/`pg_restore` for backups.

```bash
cp .env.example .env.local            # names only: write APP_ENV=development, DATABASE_URL, APP_URL, APP_ENCRYPTION_KEY (openssl rand -hex 32)
npm ci
npm run migrate                       # forward migrations   (npm run migrate:down [n] / migrate:status)
npm run create-owner -- owner@example.ma "Name"   # first owner; prints a one-time password; TOTP enrolment at first sign-in
npm run dev                           # http://localhost:3000  · /admin · /pos · /partner
npm run worker                        # background jobs: reservations expiry, Flash start/end, messages, maturity of points/commissions
```

Staging with labelled test data (refuses production; random passwords printed once):

```bash
APP_ENV=staging DATABASE_URL=postgresql://…/arzen_staging npm run seed:staging
```

Production build: `npm run build && APP_ENV=production npm start` (behind HTTPS). Never run the seed on production; the production
database starts empty and is filled through the setup wizard (/admin/setup) and the admin screens.

## Tests

```bash
npm run typecheck
npm test                                       # unit + integration incl. E01–E16 (uses TEST_DATABASE_URL or arzen_test)
E2E_DATABASE_URL=postgresql://…/arzen_staging npm run test:e2e   # browser, against a running staging server
node scripts/traceability.mjs                  # regenerates docs/IMPLEMENTATION_STATUS.md and docs/ACCEPTANCE_REPORT.md
```

CI: `.github/workflows/ci.yml` runs typecheck, migrations up → down → up, all tests, production build, seeded browser E2E and `npm audit`.

## Backups

```bash
BACKUP_ENCRYPTION_KEY=$(openssl rand -hex 32)   # keep it outside the backup location
npm run backup                                  # pg_dump + manifest (row counts, ledger and stock totals, sha256), AES-256-GCM when the key is set
npm run restore -- storage/backups/<file>.manifest.json postgresql://…/arzen_restore_check
```

Restore refuses a production target without `--allow-production` and verifies every table count and the ledger/stock totals.
Back up `STORAGE_DIR` (uploaded media) with the database. Schedule both with the host's cron.

## Providers

Payment gateway, carrier, WhatsApp/SMS/Email, Instagram/TikTok, ads platforms and the AI key are entered by the owner in
Admin → Settings → Integrations (stored encrypted, never shown again). Until a provider is connected the feature shows **BLOCKED**
with what it needs and works through its manual path (COD, wa.me links, CSV imports, copy-paste publishing). Nothing is faked.

## Rules kept in the code

- No demo data in production: test rows are `is_test_fixture` and named `[TEST]`, hidden from the production storefront.
- No publishing, paying or sending real campaigns without the owner's approval; the AI only proposes.
- No secrets in Git (checked by a test).
