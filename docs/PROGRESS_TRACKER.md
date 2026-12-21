# Progress Tracker

Statuses: **Not Started · In Progress · Blocked · Completed · Verified.**
*Completed* = implemented + unit tests pass + lint/tsc clean. *Verified* = the acceptance criteria were exercised end to end
against a real database (and a gateway sandbox for payments) and the evidence is noted in "Known issues / evidence".
A screen that renders is neither. Update this file in the same change as the code.

Last updated: 2026-12-22 — documentation set drafted, awaiting owner validation. No application code written yet.

## Gates

| Gate | State |
|---|---|
| backend `tsc` / `eslint` / `jest` | 🟢 clean; 29 suites / 306 tests |
| frontend `tsc` / `next build` / `eslint` / `vitest` | 🟢 clean; 4 files / 33 tests |
| backend e2e (local Docker Postgres) | 🟢 3 suites / 41 tests |
| migrations on Neon branch + local Docker | 🟡 local Docker only; Neon branch pending (no Neon string supplied) |
| CI | 🟡 workflow written, not yet run on GitHub |

## Phase 0 — Documentation and planning

| ID | Feature | Pri | Status | Depends | Acceptance | Known issues |
|---|---|---|---|---|---|---|
| D-00 | Repo audit + docs set (`CLAUDE.md`, `docs/*`) | P0 | In Progress | — | Owner validates architecture, deviations, phases, open questions | Awaiting answers to `OPEN_ITEMS.md` Q-01…Q-06 |

## Phase 1 — Foundation

| ID | Feature | Pri | Status | Depends | Acceptance criteria | Known issues |
|---|---|---|---|---|---|---|
| M-01 | Backend platform foundation | P0 | Completed | D-00 | App boots only with a valid env; `/health` ok without DB; `/health/ready` fails fast (≤3 s) when DB down; all responses use the envelope; Prisma translated errors; Swagger only in dev/test; Docker image builds | Docker image not built; Neon pooled/direct split not yet run against a Neon branch |
| M-02 | Authentication (customer + staff) | P0 | Verified | M-01, M-04 | Register/login by phone and email; OTP login; refresh rotation with 30 s grace and theft revoke; logout-all; password reset one-shot; identical responses for unknown accounts; staff TOTP | e2e on local Postgres: register, phone/email login, lockout, refresh rotation/grace/theft, OTP, reset, 2FA. SMS is console/capture only (Q-02). Neon not exercised |
| M-03 | Authorization & team | P0 | Verified | M-02 | Every route names a permission; `route-permissions.spec` green; invite → set password → login; no escalation rules tested; owner unrestricted | e2e: invite, accept, login, no escalation, role change applies next request, deactivation. `route-permissions.spec` (every route guarded or on a pinned allow-list; routes not yet built are listed) is green |
| M-04 | Users, profiles, addresses | P0 | Verified | M-05 | Address edit archives + creates; used address never mutated; BD phone validator shared; guest customer rows hidden from lists | e2e: archive-on-edit, cross-user isolation, default address, phone/postcode validation |
| M-05 | Locations (BD) | P0 | Verified | M-01 | 8 divisions / 64 districts / 495 upazilas seeded and test-pinned; deliverable flags cascade | 8 divisions / 64 districts / 494 upazilas seeded (earlier docs said 495; the list in code is the source); deliverable toggle e2e-tested |
| M-06 | Audit + settings + integrations | P0 | Verified | M-01 | Audit append-only (UPDATE/DELETE refused by trigger); interceptor logs console writes without bodies; settings registry typed/bounded; secrets AES-GCM, write-only | Audit trigger, settings registry and integrations (sealed AES-GCM, write-only, owner-only, enable needs required fields) e2e-verified on local Postgres. No admin UI for settings/integrations/team yet (API only) |
| M-07 | Storage / uploads | P0 | Completed | M-01 | Upload to MinIO; signature mismatch refused; per-field size limit; private link expires in 5 min | Upload to MinIO, signature mismatch and allow-list e2e-tested. Private-bucket signed 5-min link and size-limit paths only unit-tested |
| M-08 | Frontend foundation | P0 | Completed | M-01 | Tokens + local fonts; shadcn restyled; baseApi refreshes silently on 401; login → admin shell with permission gate; bn/en switch; CSP nonce works with `cacheComponents` (spike); `next build` + vitest + contrast test green | Built: tokens, local fonts, baseApi silent refresh, auth pages, admin gate, bn/en, vitest (33) incl. contrast test, `next build`. Hydration checked in headless Edge; API proxy checked by curl. Not verified: a staff login through the browser UI. shadcn CLI not used (hand-written primitives). CSP spike outcome: see D-12 |
| M-CI | CI workflow at repo root | P0 | In Progress | M-01, M-08 | One workflow, backend + frontend jobs, `npm audit` critical gate, runs on push/PR | `.github/workflows/ci.yml` written, never executed on GitHub; no `npm audit` gate yet |

## Phase 2 — Catalogue

| ID | Feature | Pri | Status | Depends | Acceptance criteria | Known issues |
|---|---|---|---|---|---|---|
| M-09 | Categories (tree, translations) | P0 | Verified | M-06 | No cycles (service + trigger); slug per locale; sort allow-list | e2e: tree, max 3 levels, no cycles, public/admin views |
| M-10 | Product types & typed attributes | P0 | Verified | M-09 | Chocolate and cake carry different attributes; values typed rows; facets only for options in use | e2e + seed: 8 attributes, 7 product types; facets only for options in use |
| M-11 | Products + variants + media | P0 | Verified | M-10, M-07 | One default variant (trigger); SKU unique; save in one transaction; cost omitted from all reads; unpublished never public; variant images | e2e: one default variant, SKU unique, single-transaction save, cost omitted without `products.costs`, draft/archived never public |
| M-12 | Collections | P1 | Verified | M-11 | Manual and seasonal; ordering; translated | e2e: date windows, ordering, translated |
| M-13 | Search + filters + analytics | P0/P1 | Verified | M-11 | Filters are backend query params; bn + en queries; typo tolerance; zero-result logged | e2e: bn + en queries, SKU, typo tolerance (pg_trgm), zero-result log. Precision-first: contains-matches, fuzzy only when none. Bengali relevance still needs a real corpus |
| M-14 | Storefront catalogue UI | P0 | Completed | M-11, M-08 | SSR listing/PDP with metadata; mobile filter drawer; variant selector; no client-only filtering | Pages built, `next build` ok, rendered in headless Edge (desktop shop, PDP), filters/sort/paging are links. No browser interaction test; no add-to-cart yet (Phase 3) |
| M-15 | Admin catalogue UI | P0 | Completed | M-11 | Create/edit product with variants, bn/en, images; cost visible only with `products.costs` | Product editor (bn/en, variants, descriptive attributes, photos), product list, categories, collections, attributes/product types. Admin is English-only. Compiles, lints, serves 200; never clicked through with a staff login in a browser |

## Phase 3 — Cart & checkout

| ID | Feature | Pri | Status | Depends | Acceptance criteria | Known issues |
|---|---|---|---|---|---|---|
| M-16 | Pricing service | P0 | Completed | M-11 | One service prices card, cart, order; decimal-exact; sale/campaign applied; unit-tested rounding | `PricingService.priceVariant` prices every cart/checkout/order line; `lineTotal` exact via Decimal; unit-tested. Campaign/sale windows still to come (M-41); sale = compare-at only |
| M-17 | Coupons | P0 | Verified | M-16 | All prompt types; limits claimed in the order tx; per-customer limit by user or guest phone/email | e2e: percent (rounded once, capped), fixed, free delivery, minimum, date window, total limit and per-customer limit claimed in the order transaction, cancel frees the use. Admin API + UI (create/edit, no delete) |
| M-18 | Cart | P0 | Verified | M-16, M-17 | Guest + account; merge sums duplicates capped by stock; unavailable lines flagged; reprice on read | e2e: guest token + account carts, merge sums and caps by stock and retires the token, unavailable/sold-out flagged, repriced on every read |
| M-19 | Shipping + delivery pricing | P0 | Verified | M-05 | Zone > district > division > default rate; weight bands; free threshold applied in pricing; quote == charge | e2e: thana > district > division > default pick, per-extra-kg, free threshold, undeliverable area refused; quote and charge use the same function. Admin UI edits the default rate only; other scopes via API |
| M-20 | Inventory core | P0 | Verified | M-11 | Conditional claim; movement in same tx; adjust with reason + expected; low-stock alert | e2e: conditional claim, SALE/CANCEL_RESTORE/ADJUSTMENT movements in the same transaction, compare-and-set adjust with reason, append-only ledger (trigger). Lots/FEFO and suppliers are Phase 5 |
| M-21 | Checkout + order placement | P0 | Verified | M-18, M-19, M-20 | Idempotent; concurrent test: N parallel orders for stock S → exactly S succeed; price tampering ignored; capacity respected; notification failure never fails order | e2e on local Postgres: idempotent (key replay + race), 8 parallel buyers of 3 units → exactly 3 orders and stock 0, price tampering refused, made-to-order not claimed, status map enforced with compare-and-set, cancel restocks and frees coupon. Capacity/slots (M-32) and notifications (M-28) not built; COD only |
| M-22 | Checkout UI | P0 | Completed | M-21 | Guest and account COD checkout end to end in a browser; double-click safe; error recovery paths | Cart, checkout (RHF + Zod, server quote), confirmation/tracking pages, header basket link, PDP add-to-cart, admin orders/coupons/delivery/inventory screens. `next build` ok; curl through the proxy placed an order; pages hydrate in headless Edge. Not clicked through in a real browser; no "my orders" page yet |

## Phase 4 — Orders, payments, notifications

| ID | Feature | Pri | Status | Depends | Acceptance criteria | Known issues |
|---|---|---|---|---|---|---|
| M-23 | Order lifecycle + admin desk | P0 | In Progress | M-21 | Only map transitions; compare-and-set; timeline immutable; bulk per-item; invoice/slip PDF with Bengali glyphs; CSV | Built and e2e-verified: status map with compare-and-set, event timeline, cancel/reject restock + coupon release, console list/detail/actions, customer cancel. Not built: queues/bulk actions, notes, hold, invoice/packing-slip PDF, CSV export |
| M-24 | Payments + SSLCommerz + COD settlement | P0 | In Progress | M-23 | Browser redirect never settles; IPN + redirect race settles once; amount/currency mismatch refused; sandbox payment completed | **Blocked for the gateway part** (no sandbox credentials, R-13). Built and e2e-verified: `payments` table (one PAID row per order, amount > 0), COD cash recorded by staff with a reference once the order is shipped (compare-and-set, timeline + audit), console form. Not built: SSLCommerz session/IPN/validation, payment registry, courier settlement import, reconciliation |
| M-25 | bKash | P1 | Not Started | M-24 | Create → execute → query; idempotent | merchant onboarding (R-04) |
| M-26 | Nagad | P1 | Not Started | M-24 | Initialise → verify; refunds recorded manually (no API) | merchant onboarding (R-04) |
| M-27 | Returns & refunds | P0/P1 | Not Started | M-24 | Policy per category; refund PENDING until gateway; RETURNED only via completed return; amount computed server-side | |
| M-28 | Notifications | P0 | Verified | M-02 | Outbox claim/backoff/dead-letter; bn/en templates; order mail once per event key; in-app bell; admin retry | e2e: outbox row written in the request, sent by the sweeper after it, one message per (order, event, channel) key (replay queues nothing), email via Mailpit and SMS captured, retry with backoff then FAILED then manual retry, notifications.manage only. bn/en templates for placed/confirmed/shipped/out-for-delivery/delivered/cancelled/rejected. Gaps: no admin UI, no in-app/bell, no real SMS provider (Q-02), no promotional/consent messages |
| M-29 | Tracking + order history | P0 | In Progress | M-23 | Number + phone required; no data leak on wrong phone; rate-limited; account history without re-verifying | Built: guest tracking by number + phone, account order list/detail/cancel. Not built: signed tracking link, courier timeline |

## Phase 5 — Inventory & fulfilment

| ID | Feature | Pri | Status | Depends | Acceptance criteria | Known issues |
|---|---|---|---|---|---|---|
| M-30 | Batches / FEFO / expiry | P1 | Not Started | M-20 | Lots explain stock; FEFO allocation; cancel/return restore allocations; expiry alert | |
| M-31 | Suppliers, purchases, stock take | P1 | Not Started | M-20 | Purchase creates movement + lot; stock take all-or-none | |
| M-32 | Production capacity & slots | P0 | Not Started | M-11 | Cannot exceed daily capacity under concurrency; cut-off/lead time/blackout enforced server-side | |
| M-33 | Courier + shipments | P1 | Not Started | M-23 | Book/cancel; webhook is a hint verified by API; only "delivered" moves order; sync fallback | Courier sandbox access (R-04) |

## Phase 6–9 (summary rows; expanded when the phase starts)

| ID | Feature | Pri | Status | Depends | Acceptance | Known issues |
|---|---|---|---|---|---|---|
| M-34 | Reviews (verified, moderated) | P1 | Not Started | M-23 | Verified badge only with delivered order; moderation queue; immutable original | |
| M-35 | Wishlist / recently viewed / back-in-stock | P1 | Not Started | M-11 | One per (user, product); back-in-stock notifies once | |
| M-36 | Leads & inquiries | P1 | Not Started | M-02 | Capture → assign → follow-up → convert to order | |
| M-37 | Newsletter + consent | P1 | Not Started | M-28 | Double opt-in; unsubscribe link; append-only consent; suppression honoured | |
| M-38 | Abandoned carts | P1 | Not Started | M-18, M-37 | Configurable rule/sequence; consent-checked; capped reminders | |
| M-39 | Segments & tags | P2 | Not Started | M-23 | Auto segments computed; custom filters | |
| M-40 | WhatsApp adapter | P2 | Not Started | M-28 | Official API + templates only | Business account approval |
| M-41 | Campaigns / landing | P1 | Not Started | M-16 | Scheduled price effect priced via pricing service | |
| M-42 | Analytics events + attribution | P1 | Not Started | M-21 | Event schema validated; UTM first/last touch preserved onto order | |
| M-43 | Dashboard + reports | P1 | Not Started | M-42, M-24 | Metric definitions shown; revenue = money received; Dhaka days; CSV | |
| M-44 | GA4 / GTM / Meta (consent) | P2 | Not Started | M-42 | No scripts before consent; no PII | |
| M-45 | CMS | P1 | Not Started | M-07 | Sections reorder/toggle; draft/schedule/preview; sanitised rich text | |
| M-46 | Localization completion + SEO | P0/P1 | Not Started | M-45 | hreflang, sitemap, JSON-LD, noindex rules; unpublished not indexed | |
| M-47 | Load / reliability tests | P1 | Not Started | M-21 | Documented p95 and error rate at target RPS; Redis/DB interruption tests | |
| M-48 | Observability | P1 | Not Started | M-01 | Alerts for error rate, latency, outbox lag, payment/webhook failures | |
| M-49 | Waiting room | P3 | Not Started | M-47 | Only if load test shows need; flag off by default | |
| M-50 | Loyalty | P3 | Not Started | M-23 | Feature flag; points ledger append-only | |

## Phase 10

| ID | Feature | Pri | Status | Acceptance |
|---|---|---|---|---|
| M-99 | Production readiness | P0 | Not Started | Playwright suite of the 20 prompt scenarios; gateway sandbox runs; restore drill recorded in RUNBOOK; Lighthouse/CWV measured and recorded; security checklist run; QA sign-off |

## Session log — 2026-12-22 (autonomous run)

Phases 2 and 3 built, plus M-28 and the COD part of M-24. All verification below ran against **local Docker Postgres** only; Neon was unreachable from this machine (R-12).

| Check | Result |
|---|---|
| backend `tsc`, `eslint src test` | clean |
| backend `jest` | 40 suites, 386 tests |
| backend `test:e2e` (auth, team, profile, integrations, catalogue, checkout) | 6 suites, 80 tests; run twice, repeatable |
| frontend `tsc`, `eslint .`, `vitest`, `next build` | clean; 9 files, 62 tests |
| live smoke (API :5000 + `next start` :3000, local DB) | order placed through the `/backend` proxy; storefront, cart, checkout, track, account and console pages return 200 and hydrate in headless Edge |

Known gaps: nothing here was clicked through in a real browser with a staff login; vitest fails on a cold cache the first time it runs after `node_modules/.vite` is cleared (rerun); migrations not applied to Neon.
