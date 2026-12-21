# Deployment

Nothing here is deployed yet. Do not use real payment/courier credentials outside production; no external deploy without the owner's go-ahead.

## 1. Environments

| Env | Database | Storage | Mail | Notes |
|---|---|---|---|---|
| local | Docker Postgres 16 `:5433` | MinIO `:9100` | Mailpit `:8026` | `docker compose up -d`; QA/e2e/seeds run **only** here |
| dev (shared) | Neon branch `dev` | S3 dev bucket | SMTP sandbox | auto-deploy from `main` (optional) |
| preview | Neon branch per PR (migration dry-run) | shared dev bucket | Mailpit-like sink | torn down on merge |
| production | Neon `main` (pooled for runtime, direct for migrations) | S3 + CDN, separate private bucket | real SMTP/SMS | gateways live only here |

## 2. Topology (production)

```
Internet ─► CDN (static + media) ─► Caddy ─┬► nasch-frontend :3000   (Next standalone)
                                           └► nasch-backend  :5000   (/api/v1, /docs off)
                                                 ├─ Neon PostgreSQL (TLS)
                                                 ├─ Redis (optional: rate-limit store)
                                                 ├─ S3 public + private buckets
                                                 └─ gateways / couriers / SMTP / SMS
```

Containers: `web`, `api`, optional `worker` (same image as `api`, `RUN_SCHEDULERS=true`; the `api` instances run with it `false` once there is more than one), Redis, Caddy. Postgres is **not** containerised in production (Neon).
Caddy handles TLS, HTTP/2, gzip/zstd, security headers, `/backend/* → api`. `TRUST_PROXY` set to the proxy hop count so rate limits see real client IPs.
Node `keepAliveTimeout` 65 s on the API (above any proxy idle timeout).

## 3. Neon specifics

- `DATABASE_URL` = **pooled** host (`-pooler`), `?sslmode=require`; used by `PrismaPg` at runtime. Keep the app pool small (`max` ≈ 10 per instance) — the pooler multiplexes.
- `DIRECT_URL` = unpooled; used only by `prisma migrate deploy/status`, seeds, and the restore drill (`prisma.config.ts` reads it).
- Cold starts: scale-to-zero adds first-query latency; production compute set to **never suspend** (or a min size); `/health/ready` deadline 3 s distinguishes "waking" from "down". Keep-alive query not used.
- Migrations: dry-run on a Neon branch cut from production, `migrate deploy`, drift check, then promote. Never against production first.
- Extensions to enable per database: `pg_trgm`, `citext`, `pgcrypto` (if used).

## 4. Environment variables

Documented in `nasch-backend/.env.example` and `nasch-frontend/.env.example` (created in Phase 1, values empty). Validated at boot
(`common/env.validation.ts`); a missing required variable stops the process.

**Backend**
| Variable | Purpose |
|---|---|
| `NODE_ENV` | `development` / `test` / `production`; unset fails closed (Swagger off, cookies `Secure`) |
| `PORT` | default 5000 |
| `DATABASE_URL`, `DIRECT_URL` | Neon pooled / direct |
| `REDIS_URL` | optional; shared throttler store |
| `ACCESS_SECRET`, `REFRESH_SECRET`, `ACCESS_EXPIRES_IN`, `REFRESH_EXPIRES_IN` | session JWTs (distinct secrets) |
| `SETTINGS_ENCRYPTION_KEY`, `SETTINGS_ENCRYPTION_KEY_PREVIOUS` | AES-256-GCM for stored credentials; rotation |
| `FRONTEND_URL` | CORS allow-list, link building fallback |
| `TRUST_PROXY` | proxy hop count |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_PRIVATE_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_PUBLIC_BASE_URL` | object storage (CDN base for public URLs) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | email (can instead be saved encrypted via the console) |
| `SMS_PROVIDER`, `SMS_API_KEY`, `SMS_SENDER_ID` | SMS adapter (Q-02) |
| `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD`, `SSLCOMMERZ_SANDBOX` | deployment default gateway account |
| `BKASH_APP_KEY`, `BKASH_APP_SECRET`, `BKASH_USERNAME`, `BKASH_PASSWORD`, `BKASH_SANDBOX` | bKash tokenised checkout |
| `NAGAD_MERCHANT_ID`, `NAGAD_PUBLIC_KEY`, `NAGAD_PRIVATE_KEY`, `NAGAD_SANDBOX` | Nagad |
| `PATHAO_*`, `STEADFAST_*` | courier accounts (or via console, encrypted) |
| `TURNSTILE_SECRET` | server-side captcha verification |
| `ORDER_UNPAID_EXPIRY_MINUTES` | default 120 |
| `AUDIT_RETENTION_DAYS` | default 365, floor 90 |
| `RUN_SCHEDULERS` | `true` on exactly the instances that run sweeps |
| `SENTRY_DSN` | dormant when unset |
| `SWAGGER_ENABLED` | explicit opt-in for `/docs` outside dev/test |
| `CSP_REPORT_ONLY` | runtime CSP escape hatch |

**Frontend**
| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_API_URL` | inlined at build; usually the same-origin `/backend` |
| `API_INTERNAL_URL` | server-side API origin (container network) |
| `NEXT_PUBLIC_SITE_URL` | canonical/OG/sitemap origin |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | captcha widget |
| `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_GTM_ID`, `NEXT_PUBLIC_META_PIXEL_ID` | analytics, consent-gated |
| `NEXT_PUBLIC_SENTRY_DSN` | inlined at build — setting it on a running deployment does nothing |

Secrets live in the host's secret store (not in git, not in images). Rotation procedure for `SETTINGS_ENCRYPTION_KEY` in `RUNBOOK.md`.

## 5. CI/CD (`.github/workflows/ci.yml`)

Jobs: `backend` (install, `prisma generate`, tsc, eslint, jest, `npm audit --omit=dev --audit-level=critical`), `backend-e2e` (Postgres service, migrate deploy,
seed:dev guard, jest e2e), `frontend` (tsc, vitest, `next build`, eslint), `docker` (build images on `main`), `release` (manual approval → migrate on branch → `migrate deploy` →
deploy → smoke `/health/ready`). Branch protection to be enabled before production (Xecom lesson: gates that don't block merges aren't gates).

## 6. Backups and recovery

| Layer | Mechanism | Retention |
|---|---|---|
| Database | Neon point-in-time restore (window per plan) + nightly `pg_dump -Fc` to a separate, versioned, encrypted bucket by a scheduled job | 30 daily + 12 monthly |
| Object storage | Bucket versioning + lifecycle; cross-region replication or periodic sync of the public media bucket | versions 30 days |
| Secrets | Held in the secret manager; export procedure for the encryption keys (without them stored credentials are unrecoverable) | — |

**Restore drill** (quarterly, and before launch): restore the latest dump to a Neon branch/local DB, run `prisma migrate status`, run the order-count and
payment-total reconciliation script against production figures, boot the API against it and place a test order. Record date, duration, result in `RUNBOOK.md`.
RPO ≤ 24 h by dump, minutes by PITR; RTO target ≤ 2 h (to be confirmed by the drill).

## 7. Observability and alerts

Structured JSON logs with request id → platform log sink; Sentry (5xx); `/health` liveness, `/health/ready` readiness; uptime monitor on both; Prometheus metrics
(request rate/latency/errors, DB pool, outbox lag, sweep last-run, payment callback failures) with alerts: error rate > 2 % for 5 min, p95 latency > 1.5 s, outbox lag > 10 min,
dead-lettered notifications > 0, payment settle failures > 0, low disk/memory, certificate expiry. Built in M-48; minimal version (health + Sentry + uptime) at launch.

## 8. Release checklist (production)

1. CI green on the release commit. 2. Migration dry-run on a prod-cut Neon branch passed. 3. Backup taken. 4. `migrate deploy`. 5. Deploy `api` then `web`.
6. Smoke: `/health/ready`, home, a PDP, COD test order on a staging mirror, gateway sandbox callback URL reachable. 7. Watch error rate 30 min. 8. Rollback = redeploy previous images; migrations are expand-only so the previous app still runs.
