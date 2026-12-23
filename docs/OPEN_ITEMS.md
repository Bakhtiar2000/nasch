# Open Items — risks, assumptions, questions

Open work only. When one closes, move it to `CLOSED_ITEMS.md` (created on first closure) with the evidence.

## Questions for the owner (each has the default we will use if you don't object)

| # | Question | Default we proceed with | Blocks |
|---|---|---|---|
| Q-01 | **Neon**: please provide (or create) the project, with **pooled** and **direct** connection strings for a dev branch, via `.env` (never in chat/commits). Is there one project for dev + prod, or separate? | Local Docker Postgres for all development until given; Neon branch used for migration dry-runs once provided. | Phase 1 step 3 (first migration on Neon) |
| Q-02 | **SMS provider** for OTP and order SMS in Bangladesh (e.g. SSL Wireless, BulkSMSBD, Alpha SMS, Twilio). Masking/sender-ID registration is needed for transactional SMS. | `SmsChannel` adapter interface + console/Mailpit dev sender; provider added when chosen. OTP login ships behind that adapter. | Real OTP in production |
| Q-03 | **Launch cut**: MVP = Phases 1–5 + reviews + newsletter + CMS core + SEO; CRM leads, abandoned carts, analytics dashboards, WhatsApp, loyalty, waiting room after launch. OK? | Yes, as written in `IMPLEMENTATION_ROADMAP.md`. | Phase ordering after 5 |
| Q-04 | **Approve deviations** from your prompt in `PROJECT_CONTEXT.md` §5: `/api/v1` prefix (Xecom has none); DB-outbox notifications instead of BullMQ; no multi-tenancy; keep **moderated + verified-purchase reviews** (opposite of Xecom D-17); stock decremented at placement with expiry sweep rather than a reservation table. | All approved. | Schema v1 |
| Q-05 | **Merchant accounts**: do you already hold SSLCommerz / bKash / Nagad sandbox (or live) credentials, and Pathao / Steadfast accounts? | SSLCommerz sandbox first (public sandbox signup); bKash, Nagad, couriers built to their docs and tested when credentials exist. They stay *Completed*, not *Verified*, until then. | Verification of M-24…M-26, M-33 |
| Q-06 | **Hosting target**: Docker on a VPS behind Caddy (default), or managed (Vercel for web + a container host for API)? S3: AWS S3, Cloudflare R2 or self-hosted MinIO? | VPS + Docker + Caddy; S3-compatible storage with endpoint configurable. `cacheComponents`/proxy design works on both. | Phase 10 only |
| Q-07 | **Brand assets**: logo, product photography, brand copy, and which display serif (DM Serif Display vs Cormorant Garamond). | Typographic wordmark, neutral placeholder imagery in `seed:dev` only, DM Serif Display. | Visual polish, not function |
| Q-08 | **i18n URLs**: Bengali at `/…`, English at `/en/…` (default locale unprefixed)? | Yes. | M-08 |

## Risks

| # | Risk | Severity | Mitigation / trigger |
|---|---|---|---|
| R-01 | Scaffold has Next 16.5 with `cacheComponents` + `partialPrefetching`; per-request CSP nonce, locale, and cookies are dynamic data that interact with it, and `AGENTS.md` says its APIs differ from training knowledge. | High | Phase 1 spike *first*: read bundled docs, prove nonce CSP + i18n + proxy rewrite under `cacheComponents`; fallbacks in D-12. If it fights the design, turn the flag off (it is the scaffold default, not a requirement). |
| R-02 | Neon scale-to-zero latency, connection limits, and transaction-mode pooling vs Prisma features (advisory locks, `SET LOCAL` used by our triggers/overrides). | High | `SET LOCAL` only inside an explicit transaction (works with pooler); migrations on direct URL; production compute never suspended; load test M-47. |
| R-03 | Overselling / double order under concurrency (flash sales, Eid). | High | Conditional-update claims, idempotency key, concurrent integration test is an acceptance criterion of M-21 and M-32. |
| R-04 | Payment/courier sandboxes require merchant onboarding; bKash/Nagad flows are gated. | Medium | Build to official docs behind adapters; mark *Completed* not *Verified* until a sandbox transaction runs; never fake success in production. |
| R-05 | DB-outbox notifications may lag at high volume. | Medium | Outbox lag metric + alert; adding BullMQ later only changes the dispatcher (the outbox table and `notify()` stay). Trigger: lag > 10 min sustained or > ~20k deliveries/day. |
| R-06 | Bengali shaping in generated PDFs (invoice/packing slip) — many PDF libs don't shape Indic scripts. | Medium | Render PDFs from HTML with headless Chromium (Playwright) or a shaping-capable lib; embed Noto Sans Bengali; test with a conjunct-heavy string. |
| R-07 | Bangladesh location data (494 upazilas) accuracy; some areas lack courier coverage. | Medium | Source from a published dataset, pin counts in a test, per-place `deliverable` flags and zone rates configurable. |
| R-08 | Perishable rules (cut-off, lead time, capacity) are the most business-specific logic and easiest to get wrong. | Medium | Pure `capacity-rules.ts` with table-driven tests; business sign-off on rules before M-32. |
| R-09 | Scope. The prompt describes ~50 modules; trying them all produces unverified code. | High | Phases + launch cut; tracker forbids *Verified* without end-to-end evidence; P3 items stay off. |
| R-10 | Version skew in the backend scaffold (Jest 30 with ts-jest 29; ESLint/typescript-eslint versions). | Low | Align in Phase 1 step 1; mirror Xecom's working lock. |
| R-11 | Food-law labelling (BSTI/allergen/expiry display) and BD VAT/consumer rules not reviewed by a professional. | Medium | Fields exist (allergens, expiry, batch, VAT-inclusive); business must confirm legal wording and VAT registration details before launch. |
| R-12 | **Neon unreachable from the build machine.** Every Postgres TLS connect (pooled and direct) resets or times out while TCP and HTTPS work, so it looks like a network-level block. Migrations were applied and tested only on local Docker Postgres. | High | From a network that reaches Neon: create a Neon branch, `prisma migrate deploy` every migration (includes `CREATE EXTENSION pg_trgm`), run a drift check, then `db:seed`. Until then nothing is Verified against Neon. |
| R-13 | **No payment gateway sandbox credentials.** Online payment (M-24 to M-26) cannot be verified without them; orders are cash-on-delivery only. | High | Owner supplies SSLCommerz sandbox store id/password (entered in Integrations, never in chat); then build M-24 against the sandbox. |
| R-14 | ~~Analytics retention sweep not built~~. **Closed:** built with M-48 (D-53): raw events folded into `analytics_daily` after 13 months, every 6 hours; notification bodies deleted after 90 days. | Closed | Stalled-sweep alert `NaschRetentionStalled`. |
| R-15 | Analytics ids are hashed with a key derived from `ACCESS_SECRET` (purpose-labelled, like the tracking link). A dedicated `ANALYTICS_SECRET` would let one be rotated without the other. | Low | Add the env var at deployment time |
| R-16 | A redirect or not-found decided inside a streamed page is sent as 200 with an instant meta refresh / `noindex` (Next streaming), not a real 308/404 status. Browsers and Google follow it; some crawlers and link checkers will not. | Low | If it matters: resolve redirects in `proxy.ts` from a small cached list, or render product/page lookups before the shell streams |
| R-17 | Bengali storefront and console copy has not been reviewed by a native speaker. | Medium | Owner or a copywriter reviews `nasch-frontend/lib/messages/bn.ts` and the notification templates before launch. |
| R-18 | ~~Email/SMS not sent~~ (was a second R-14). **Closed:** M-28 built the notification outbox; order placement and status changes call `NotificationService.notify`. Sending still needs SMTP/SMS credentials in Integrations. | Closed | Enter the credentials in `/admin/integrations` before launch. |
| R-19 | ~~`RUN_SCHEDULERS` documented but not read~~. **Closed:** every sweep checks it at start-up (`src/common/schedulers.ts`); default on; boot refuses a value other than true/false. | Closed | — |
| R-20 | Storefront listings sorted by **name or price** still load every matching product and sort in Node, so their cost grows with the catalogue. The default and "newest" orders (shop, category, collection pages; the bulk of traffic) page in SQL since 2026-12-23: on 2,045 products, 200 reads/s went from collapse to p95 29 ms (`docs/LOAD_TEST.md`). The price sort also orders by the lowest **list** price, not the campaign price `PricingService` shows, so during a campaign the order can disagree with the prices on screen. | Low | Before the active catalogue passes ~1,000 products: a per-locale sort name and a stored effective minimum price (maintained with campaign refreshes), then page those orders in SQL too |
| R-21 | On-demand cache refresh (D-55) drops tags in the web process that receives the call. With more than one web instance, the others keep serving their cached copy until it expires (minutes). | Low (one web instance at launch) | Before scaling the web app out: a shared cache handler with tag coordination (`cacheHandlers`, see Next's docs), or call every instance |
| R-22 | Orders do not refresh the storefront cache, so a product that just sold out can show as available for a few minutes (and one restocked, as sold out). The order itself claims stock, so nobody is sold what is not there; they are told at checkout. | Low | If it bothers shoppers: refresh `catalogue` when a variant crosses zero, not on every order |

## Assumptions

1. Single brand, single country at launch; currency BDT only; VAT included in prices; one default VAT rate configurable.
2. One warehouse/production site (no location-level stock).
3. Admin is used by a small trusted team; 2FA optional per user, enforceable by setting.
4. Customers identify primarily by phone; email optional. Guest checkout allowed.
5. COD is a payment method with its own settlement (courier remittance); delivered ≠ paid.
6. Google/social sign-in is out of scope for v1.
7. Product media are uploaded to object storage; no external hotlinking.
8. Search starts on Postgres; no external engine until measured need.
9. No real credentials are used before explicit authorization; seeds never run on production data.
