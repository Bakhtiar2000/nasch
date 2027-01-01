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
| `ACCESS_SECRET`, `REFRESH_SECRET`, `ACCESS_EXPIRES_IN`, `REFRESH_EXPIRES_IN` | session JWTs (distinct secrets, each ≥ 32 characters outside development/test: boot refuses shorter). Rotating `ACCESS_SECRET` signs everyone out and nothing else (D-62) |
| `LINK_SECRET`, `LINK_SECRET_PREVIOUS`, `ANALYTICS_SECRET` | required outside development/test, each ≥ 32 characters and different from every other secret (boot refuses otherwise; locally an unset one falls back to `ACCESS_SECRET`). `LINK_SECRET` signs the order-tracking and unsubscribe links sent by SMS/email; after rotating it, put the old value in `LINK_SECRET_PREVIOUS` (comma-separated) so links already sent keep opening, and drop it once they no longer matter (after a leak, do not keep it). `ANALYTICS_SECRET` keys the anonymous visitor/session ids; rotating it only restarts visitor counts. **First deploy after a shop has sent links under `ACCESS_SECRET`:** set `LINK_SECRET` to a new value and `LINK_SECRET_PREVIOUS` to the current `ACCESS_SECRET` (D-62) |
| `BCRYPT_SALT_ROUNDS` | password hashing cost; ≥ 12 outside development/test (boot refuses lower); tests use 4 for speed |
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
| `ORDER_UNPAID_EXPIRY_MINUTES` | default 120 |
| `AUDIT_RETENTION_DAYS` | default 365, floor 90 |
| `RUN_SCHEDULERS` | default `true`; `false` stops this instance's sweeps (outbox, reminders, stock alerts, retention). Sweeps are safe on several instances at once, so this only saves repeated work; campaign prices refresh everywhere regardless |
| `METRICS_TOKEN` | enables `GET /metrics` (Prometheus, outside `/api/v1`); ≥ 32 characters; unset = the route answers 404 |
| `MAX_IN_FLIGHT` | default `100`; requests one instance serves at once before it answers 503 + `Retry-After` (writes get 25 % more); `0` = no shedding. Measured in `docs/LOAD_TEST.md` |
| `REVALIDATE_URL` + `REVALIDATE_SECRET` | set together or not at all; the storefront's `/api/revalidate` on its **internal** origin (e.g. `http://web:3000/api/revalidate`) and a shared secret ≥ 32 characters (same value as the web app's). A console change then refreshes the storefront's cached reads at once (D-55); unset = they expire on their own within minutes |
| `INDEXNOW_KEY` | optional; 8–128 letters, digits or hyphens (boot refuses another shape). Same value on the web app. Every 10 minutes the API tells IndexNow (Bing, Yandex, Seznam, Naver…) which ever-public pages changed (D-85); never from development or test |
| `DATABASE_POOL_MAX` | default `10` (pg); connections per instance. Keep instances × this under the database's connection limit; raising it did not add throughput in M-47 |
| `SENTRY_DSN` | dormant when unset |
| `SWAGGER_ENABLED` | explicit opt-in for `/docs` outside dev/test |
| `CSP_REPORT_ONLY` | runtime CSP escape hatch |

**Frontend**
| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_API_URL` | inlined at build; usually the same-origin `/backend` |
| `API_INTERNAL_URL` | server-side API origin (container network) |
| `NEXT_PUBLIC_SITE_URL` | canonical/OG/sitemap origin |
| `MEDIA_ORIGIN` | **required for photos**, at build *and* at start: the API's `S3_PUBLIC_URL` (the CDN base, e.g. `https://media.nasch.com.bd/nasch-public`). The storefront's image optimizer fetches, resizes and re-encodes photos only from under this URL and serves them from its own origin (`/_next/image`, D-63); unset, no uploaded photo is shown and the build prints a warning. Resized copies are cached on the web server's disk (`.next/cache/images`) for 31 days; give it a persistent volume or accept re-encoding after each deploy. A private-network host (localhost) is allowed only for local MinIO |
| `REVALIDATE_SECRET` | runtime, not public; same value as the API's. Unset = `/api/revalidate` answers 404 and cached pages expire on their own (D-55). With more than one web instance, configure shared tag coordination first (OPEN_ITEMS R-21) |
| `INDEXNOW_KEY` | runtime; the API's value. Served at `/indexnow-key.txt` (the key is public by design); unset = 404 |
| `NEXT_PUBLIC_GA_ID` (G-…), `NEXT_PUBLIC_GTM_ID` (GTM-…), `NEXT_PUBLIC_META_PIXEL_ID` (digits), `NEXT_PUBLIC_CLARITY_ID` (Clarity project id, lower-case letters/digits; D-114: also set the project's masking to Strict or Balanced in Clarity) | third-party tags, inlined at build **and** baked into the CSP at build: changing one needs a rebuild. Loaded only after consent; a malformed id is ignored. Tags added inside a GTM container need their origins added to the CSP in `next.config.ts` |
| `NEXT_PUBLIC_SENTRY_DSN` | inlined at build — setting it on a running deployment does nothing |

Secrets live in the host's secret store (not in git, not in images). Rotation procedure for `SETTINGS_ENCRYPTION_KEY` in `RUNBOOK.md`.

## 5. CI/CD (`.github/workflows/ci.yml`)

Built: `backend` (`npm audit --omit=dev --audit-level=critical`, `prisma generate`, tsc, eslint, jest, build, MinIO buckets, e2e against a
Postgres service), `frontend` (audit gate, tsc, eslint, vitest, `next build`), `ui` (after both: builds the two apps, installs Chromium, runs the
browser suite `npm run test:ui` against a throwaway `nasch_ui` database and Mailpit; report uploaded on failure). Not built yet: `docker` (build
images on `main`) and `release` (manual approval → migrate on branch → `migrate deploy` → deploy → smoke `/health/ready`). None of it has run on
GitHub yet (M-CI). Branch protection to be enabled before production (Xecom lesson: gates that don't block merges aren't gates).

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

Structured JSON logs with request id → platform log sink; Sentry (5xx); `/health` liveness, `/health/ready` readiness; uptime monitor on both.

**Metrics (M-48, built).** `GET /metrics` on the API (outside `/api/v1`, so the storefront's `/backend` proxy never reaches it) serves Prometheus text when
`METRICS_TOKEN` is set; scrape it with `Authorization: Bearer <METRICS_TOKEN>` as job `nasch-api`. A missing or wrong token gets the same 404 as an unset one.
Exported: `nasch_http_requests_total{method,route,status}` and `nasch_http_request_duration_seconds` (route = the matched pattern, `unmatched` otherwise;
never a raw URL), `nasch_job_runs_total{job,result}` and `nasch_job_last_success_timestamp_seconds{job}` for every background sweep,
`nasch_notifications_pending` / `_failed` / `_due_lag_seconds` (read at scrape time, 2 s deadline), `nasch_metrics_database_up`, and the Node process
defaults (memory, CPU, event-loop lag). Every sweep runs through one runner that logs and counts a failure instead of letting it escape: a rejected
timer promise would otherwise end the process (Node's default for unhandled rejections), so one database blip during a sweep used to be able to
take the API down. Checked live by stopping the local database under a running API: liveness stayed 200, readiness went 503 and back.

**Alerts** are in `nasch-backend/ops/prometheus-alerts.yml` (load with `rule_files:`; a unit test fails if a rule names a metric the API does not
export): API down 2 min, 5xx > 2 % for 5 min, p95 > 1.5 s for 10 min, outbox lag > 10 min, new dead letters, metrics cannot read the database,
a job failing repeatedly, the notification sender or campaign-price reload stalled, the listing price order not following campaigns (warning), a retention sweep stalled for two days, memory, event-loop lag,
and the instance shedding load for 5 min (at capacity: add an instance; see `docs/LOAD_TEST.md`).
Not covered by these rules: disk and certificate expiry (node/blackbox exporter on the host), and payment-gateway failures (no gateway is built
yet; M-24 adds its counter and rule).

## 8. Release checklist (production)

1. CI green on the release commit. 2. Migration dry-run on a prod-cut Neon branch passed. 3. Backup taken. 4. `migrate deploy`. 5. Deploy `api` then `web`.
6. Smoke: `/health/ready`, home, a PDP, COD test order on a staging mirror, gateway sandbox callback URL reachable. 7. Watch error rate 30 min. 8. Rollback = redeploy previous images; migrations are expand-only so the previous app still runs.
