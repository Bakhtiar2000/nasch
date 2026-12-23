# NASCH — Project Context (living architecture memory)

> Status: **proposed — awaiting owner validation** (2026-12-22). Nothing below is built yet.
> When code and this file disagree, fix this file in the same change.

## 1. Repository audit (2026-12-22)

| Area | Finding |
|---|---|
| Layout | Git repo `Nasch/` with one commit (`first commit`); two sibling scaffolds `nasch-backend/`, `nasch-frontend/`. No `docs/`, no CI, no Docker, no root README. A stray empty file `C:UsersUser.claudeclaude-notify-signalsstop` sits in the root (a hook artefact; add to `.gitignore`, do not commit). |
| Backend | Fresh `nest new`: Nest 11, `AppController/AppService` only. No Prisma, config, validation, Swagger, auth, logging, Docker. Port 3000 default. Jest 30 + ts-jest 29 (version skew — align). |
| Frontend | Fresh `create-next-app`: **Next 16.5.3, React 19.3.1, Tailwind 4.3.3** (via `@tailwindcss/turbopack`, not the PostCSS plugin Xecom uses). `next.config.ts` enables `cacheComponents` and `partialPrefetching`; `AGENTS.md` warns the Next version has breaking changes and tells us to read `node_modules/next/dist/docs/` first. Default Geist/Arial styles, no shadcn, no `components.json`, no tests. |
| Database | None. Target: Neon PostgreSQL. |
| Auth / UI / API conventions / env / Docker / tests | Nothing exists. Everything is greenfield. |
| Risk | `cacheComponents` changes how request-time data (cookies, headers, per-request CSP nonce, locale) must be read. It is on from the start, so the CSP and i18n design (D-12, D-13) must be proven against it in Phase 1, not assumed. |

Conclusion: no existing implementation to preserve. We build on the scaffolds, keeping their folder
names (`nasch-backend`, `nasch-frontend`) because that is the Xecom convention.

## 2. System shape

```
Browser ──► nasch-frontend (Next 16, SSR/RSC; storefront + /admin) ──/backend/* proxy──► nasch-backend (NestJS)
                                                                                         │
                                         ┌────────────────┬──────────────┬───────────────┼───────────────┐
                                         ▼                ▼              ▼               ▼               ▼
                                   Neon PostgreSQL   S3 / MinIO   Payment gateways   Couriers      SMS / SMTP / WhatsApp
                                   (source of truth) (media)      (SSLCommerz,       (Pathao,      (adapters, outbox)
                                                                   bKash, Nagad)      Steadfast…)
                                   Redis (optional: shared rate-limit store only)
```

A modular monolith: one NestJS process (plus the same image run as scheduler where needed), one
database. No microservices (principle 9). Details: `SYSTEM_ARCHITECTURE.md`.

## 3. Layering and conventions (from Xecom)

- **Folders** — backend: `src/main/<module>/`, `src/common/` (pure helpers, DTO bases, upload, throttle),
  `src/lib/` (storage, integration config, secret box), `src/prisma/`, `src/error/`, `src/guard/`,
  `src/utils/` (money, sendResponse, pagination), `src/generated/prisma` (client output, git-ignored).
  Frontend: `app/(storefront)`, `app/(admin)`, `app/(auth)`, `components/{ui,storefront,admin,…}`,
  `redux/{api,features}`, `lib/*.schema.ts`, `hooks/`, `types/`, `constants/`, `route/`.
- **Module = controller + service + repository + dto + module.** Pure rule files sit beside them
  (`order-status.ts`, `shipping-rules.ts`, `purchase-rules.ts`, `coupon-rules.ts`) so they are unit-testable
  without Nest. Controllers are thin and use `@Res()` + `sendResponse`.
- **Envelope** — success `{ statusCode, success, message, meta, data }`; error
  `{ success:false, message, statusCode, errorDetails, path, method }`. Prisma errors are translated in
  `src/error/prisma-error.ts` (P2002 → 409). Never forward Prisma messages.
- **List endpoints** — `pageNumber`, `pageSize`, `sortBy` (allow-listed), `sortOrder`, `searchTerm`,
  `fields` (only via `scalarSelect`). Large public catalogues also offer cursor pagination (D-18).
- **Swagger** from DTOs via the Nest CLI plugin; `/docs` off unless `NODE_ENV=development|test` or `SWAGGER_ENABLED=true`.
- **API base** — global prefix **`/api/v1`** (deviation D-02). Browser calls `/backend/*` on its own
  origin; `proxy.ts` forwards (same-origin ⇒ simple cookies, no CORS surface).
- **Frontend state** — Redux Toolkit + RTK Query (one `baseApi`, tag invalidation); `redux-persist`
  persists the *user object only*, never a token. Access token in memory; refresh token in an HttpOnly cookie.
  Forms: React Hook Form + Zod. Toasts: sonner. Animations: framer-motion, respecting `prefers-reduced-motion`.

## 4. Decisions

Each decision has a number so docs and code comments can cite it.

| # | Decision | Why |
|---|---|---|
| D-01 | Two sibling apps at repo root, no shared package. Frontend types are hand-written; e2e asserts payloads. | Xecom convention; the owner's chosen reference. A shared-types package adds a build step for one team. The Xecom lesson (F-49: hand-written types can't catch a payload gap) is handled by payload-asserting e2e tests. |
| D-02 | API is versioned: global prefix `/api/v1`. | Deviation from Xecom (unversioned). A national brand will add a mobile app/partners; cost today is one line. |
| D-03 | **Single brand, no multi-tenancy.** | Xecom's tenant extension is the heaviest part of that codebase and Nasch is one business. Locale, currency, zones and gateways are *configuration*, so expansion is still open. |
| D-04 | Prisma 7, `prisma-client-js` generator → `src/generated/prisma`; multi-file schema in `prisma/models/*.prisma`; `PrismaService` uses `PrismaPg` adapter. Runtime uses Neon's **pooled** URL (`DATABASE_URL`); migrations use the **direct** URL (`DIRECT_URL`) via `prisma.config.ts`. | Neon pooler (PgBouncer, transaction mode) is unsafe for migrations/advisory locks. |
| D-05 | Auth: access JWT (short, in memory) + refresh token (HttpOnly cookie) naming a `RefreshSession` row; rotation with 30 s grace, reuse after grace = theft ⇒ revoke all. `AuthGuard` reads id/role/permissions from the **DB row**, never token claims. Customers: phone+password, email+password, OTP login. Staff: email+password, optional TOTP 2FA. | Xecom D-23 / F-55 / F-64. OTP and 2FA are additions for Bangladesh phone-first behaviour and admin safety. |
| D-06 | RBAC: permission catalogue in one file; roles are rows (`team_roles`) with permission sets; presets for the 10 prompt roles; field-level permissions (e.g. `products.costs`). `route-permissions.spec.ts` fails the build on a role-named guard or an unused permission. | Xecom D-50; prompt asks for configurable roles. |
| D-07 | Money: `Decimal(12,2)` BDT, `money.ts`, `lineTotal()` for weight-priced lines (only if needed), VAT **included** in prices, order keeps `taxRate`/`taxAmount` from when placed. Currency column on money-bearing rows. | Xecom D-52 + prompt "store currency explicitly". Bangladesh VAT is price-inclusive in retail. |
| D-08 | **Stock is decremented at order placement** (claimed with `updateMany … gte`), released on cancel/expiry. "Reserved" is an *unpaid online order*, derivable, not a second counter. Unpaid online orders expire via a sweep (`ORDER_UNPAID_EXPIRY_MINUTES`); COD never expires. | Xecom F-18/F-22. A separate reserved counter doubles the invariants; the prompt's "reservation" requirement is met by the claim + expiry sweep. |
| D-09 | Perishables: `inventory_batches` (lots) explain the count, never replace it; FEFO allocation only for products flagged `trackBatches`; made-to-order products have **no stock number** but a daily capacity (`production_capacity_rules`), lead time, cut-off and blackout dates, checked inside the order transaction. | Xecom D-38 + prompt §22. |
| D-10 | Order status map in `order-status.ts` (compare-and-set). Hold is a flag (`orders.hold`), not a status. Partially/fully refunded are **payment** states, never order states. `RETURNED` only via a completed return. Full map: `ORDER_LIFECYCLE.md`. | Xecom D-13/D-29/D-44; prompt asks the states be explicit — they are, with the split between fulfilment and payment kept clean. |
| D-11 | Payments: `Payment` (one per order), `PaymentTransaction` (each gateway attempt/callback), `Refund` (PENDING until the gateway says so). Gateway adapters behind `PaymentGatewayRegistry` (SSLCommerz first; bKash, Nagad next; COD is a method with no adapter). Callbacks `@SkipThrottle`, idempotent by `(provider, transactionId)`. `assertMethodOffered` refuses a hidden method server-side. | Xecom D-12/D-25/D-29. |
| D-12 | Frontend security: **static CSP in `next.config.ts` headers** (`script-src 'self' 'unsafe-inline'`; no third-party origins, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`, `form-action 'self'`, `connect-src 'self'`). **Phase 1 spike outcome:** a per-request nonce (proxy) cannot coexist with `cacheComponents` — Next documents PPR as incompatible with nonce CSP, and the prerendered shell's scripts carry no nonce (observed). An SRI-only policy would block the inline bootstrap scripts, so the documented no-nonce policy is used. Residual risk: inline-script injection is not blocked by CSP; mitigated by React escaping, server-side `sanitize-html`, no third-party scripts. Revisit if a CMS/raw-HTML surface appears. Also: Redux's store uses `Math.random()`, so the store lives in dynamic `WithStore` islands (header, forms, console), never around server content. The browser talks only to its own origin; `/backend/*` is rewritten to the API. | Xecom F-66; proven against `cacheComponents` in Phase 1. |
| D-13 | i18n: Bengali default, English secondary. URLs are `/…` (bn) and `/en/…` (`as-needed` prefix, via next-intl if it works with `cacheComponents`, else a small own router). **Content translations are rows** (`*_translations`: `(entityId, locale)` unique) not JSON, so search, SEO and exports can query them. UI strings in message files. Fallback bn→en, never auto-translate. Bengali digits are display-only. | Prompt §30; Xecom has no i18n so this is new design. |
| D-14 | Notifications: DB **outbox** (`notifications` + `notification_deliveries`) drained by a scheduler (`@nestjs/schedule`) with claim, exponential backoff, give-up, dead-letter state, admin retry. Channels are adapters: email (SMTP), SMS (provider TBD, Q-02), WhatsApp (official API), in-app. **No BullMQ in v1.** Redis stays optional (shared rate-limit store). Revisit when outbox lag or volume says so (trigger in `OPEN_ITEMS.md` R-05). | Xecom D-47. Prompt names BullMQ, but the owner's instruction is to follow Xecom; a DB outbox is transactional with the order and needs no extra infra. |
| D-15 | Uploads → S3/MinIO via `storage.service.ts`; public bucket (product media, anonymous `GetObject`, never `ListBucket`); **private bucket** for return evidence/lead attachments, signed 5-min links. Served via CDN with immutable keys. | Xecom D-22 / support attachments. |
| D-16 | Search: PostgreSQL FTS (`simple` config) + `pg_trgm` over translations, SKU, flavour attributes. Bengali has no stemmer in Postgres, so trigram similarity gives typo tolerance. `search_queries` table records queries/zero-results/clicks. Dedicated engine only on measured need. | Prompt §18 itself says start with Postgres. |
| D-17 | Product attributes are **typed rows**, defined per `ProductType` (Chocolate: cocoa %, flavour…; Cake: serving size, flavour…). Variant axes (50g/80g/100g; 4/9/16 pcs) are `VariantOption` rows. No attribute JSON on the product. Facets come from `GET /products/facets` (only options in use). | Xecom D-34. |
| D-18 | Catalogue listing uses offset pagination with a hard max page size; infinite scroll/very large lists get a keyset cursor on `(createdAt,id)` — added when the catalogue passes ~10k SKUs, not before. | Avoid premature complexity. |
| D-19 | Reviews: **verified-purchase badge and moderation are required** (prompt §13), the opposite of Xecom's D-17. Review is `PENDING→PUBLISHED/REJECTED`; the original text is immutable (admin edits are moderation fields + a response). One review per (customer, product) by unique constraint. | Product requirement; food brand trust. |
| D-20 | Guests: guest orders hang off a passwordless customer with a synthetic `@guest.local` email and `isGuest`; phone is the real contact key for a guest. Guest cart token travels in `X-Guest-Token` header, redacted from logs. Public tracking requires **order number + phone**, rate-limited. | Xecom D-14/F-26 + prompt §7. |
| D-21 | Admin console is inside `nasch-frontend` under `app/(admin)/admin`, gated server-side and by `ProtectedRoute`. A separate deployable is a later option, not a v1 need. | Prompt and Xecom agree. |
| D-22 | Settings: typed business settings on `store_settings`; operational knobs in a **settings registry** (`setting-registry.ts`: keys, types, bounds, defaults, public/private). Credentials in `integrations`, encrypted, write-only. | Xecom D-25/D-46. |
| D-23 | Analytics: first-party `analytics_events` table written by the backend for funnel/attribution/financial truth; GA4/GTM/Meta are *additional*, consent-gated, and receive no PII. Attribution (first/last touch) captured at landing, stored on cart → order. | Prompt §19 "do not rely on browser tracking for financial reporting". |
| D-24 | Courier adapters behind `CourierRegistry`; the courier's API is asked for status — a webhook is only a hint. Only "delivered" moves an order. A courier's delivered ≠ cash settled (COD settlement is separate). | Xecom D-49/D-58. |
| D-25 | Optional features (loyalty, waiting room, WhatsApp, multi-location stock) are **feature flags in the settings registry**, default off, and gate their whole controller. | Prompt keeps these off until the business is ready; Xecom D-33/D-36 pattern without the per-shop registry. |

### Phase 2 decisions (catalogue)
- **D-13 Admin console is English-only.** Storefront is bn/en; staff screens are not translated yet. Product content has bn/en tabs.
- **D-14 Search is precision-first.** Substring (ILIKE) matches on name/SKU/description win; trigram fuzzy (>= 0.3) only runs when nothing matches. Loose fuzzy returned everything.
- **D-15 Listing sort/paging runs on the candidate set in memory** (prices come from `PricingService`, not a column). Fine for a confectionery catalogue; revisit past a few thousand products.
- **D-16 `PricingService` is minimal in Phase 2** (`priceVariant`: price, compare-at, on-sale). Coupons are applied to the basket total (M-17); campaigns arrived in M-41 behind the same method (D-47), which now takes the product id.
- **D-17 Categories and product types are seeded structure** (`db:seed`); the 12 sample products are `seed:dev` only.
- **D-18 Storefront data is cached** (`'use cache'`, tag `catalogue`) and read inside `RuntimeOnly` so `next build` does not need the API.

### Phase 3 decisions (cart and checkout)
- **D-19 The basket is a server row.** Guests are found by a random 256-bit token the browser keeps (header `x-cart-token`, stored hashed); accounts by user id. The first request carrying both merges (sum, cap by stock) and retires the token.
- **D-20 Checkout prices from the basket only.** The request carries no prices, totals or line items; unknown body fields are rejected (`forbidNonWhitelisted`). The page's totals come from `POST /checkout/quote`, which runs the same code as the charge.
- **D-21 Idempotency.** `Idempotency-Key` header (16–64 chars) is unique on `orders`; a replay or a lost race returns the first order. The browser keeps one key per attempt in `sessionStorage` until success.
- **D-22 One transaction places an order**: order number from a Postgres sequence, order + lines + first event, stock claims (variants sorted to avoid deadlocks), coupon claim under an advisory lock, basket cleared. Any failure rolls back everything.
- **D-23 Guests find an order by number + phone** (`/orders/track`, throttled). Not a secret link; a proper signed tracking link is M-29.
- **D-24 Coupon uses are freed on cancel/reject** (redemption deleted, `usedCount` decremented) in the same transaction as the restock.
- **D-25 No default delivery rate is seeded in production.** `seed:dev` creates one. Until the owner sets a default rate, checkout answers "Delivery is not set up for this area yet".
- **D-26 Online payment methods are refused server-side until M-24.** The order stores `paymentMethod`/`paymentStatus` already.

### Phase 4–5 decisions (so far)
- **D-27 Notifications are an outbox table** swept every 15 s (up to 10 batches of 20 per tick, `FOR UPDATE SKIP LOCKED`, 2-minute lease). Dedupe key `order:{id}:{event}:{channel}`. Retries at 1 m, 5 m, 30 m, 2 h, then FAILED; staff can retry. `NOTIFICATIONS_SWEEP=off` disables the timer (tests).
- **D-28 COD becomes PAID only by a staff cash record** with a reference, and only once the order has left the shop (SHIPPED or later). One PAID payment per order (partial unique index).
- **D-29 Delivery days are Dhaka calendar days** (`src/common/dhaka-time.ts`). Earliest day = today (or tomorrow after `delivery.cutoffHour`) + ceil(lead hours / 24), at least one day, past closed days; window `delivery.maxDaysAhead`.
- **D-30 Kitchen capacity is claimed like stock**: one `INSERT … ON CONFLICT DO UPDATE … WHERE used + n <= dailyMax` per rule in the order transaction, recorded in `order_capacity_claims` and returned on cancel/reject. Stocked items never need a day.
- **D-31 Returns are a module of their own** (`src/main/returns`), the only path to `RETURN_REQUESTED`/`RETURNED`. One open return per order (partial unique index). Customers ask only for DELIVERED orders within `returns.windowDays` (default 7). Perishable lines (made to order, or shelf life ≤ 14 days) come back only for DAMAGED/WRONG_ITEM and are never restocked. Staff open returns from SHIPPED onwards, including DELIVERY_FAILED (starts APPROVED, cannot be rejected). Flow: REQUESTED → APPROVED → RECEIVED → COMPLETED, or REJECTED (order back to DELIVERED); every step compare-and-set.
- **D-32 Refunds are computed by the server and recorded, not sent.** Amount = returned units at the price paid, less their proportional share of the order discount, plus the delivery fee only for shop-fault returns when approved with `refundDelivery`, capped at paid − already refunded. Recording one needs `payments.refund` plus a manual method (cash/bKash/Nagad/bank) and a reference; GATEWAY is refused until M-24. Unpaid COD returns refund nothing. Order becomes RETURNED only when every unit is back; payment status becomes PARTIALLY_REFUNDED/REFUNDED.
- **D-33 One route answers with a file, not the envelope**: `GET /admin/orders/export` returns `text/csv` (UTF-8 BOM so Excel reads Bengali; cells starting `= + - @` are prefixed with `'` against formula injection; `Cache-Control: no-store`). Its errors still go through the global filter as JSON.
- **D-34 Invoices and packing slips are printed by the browser** (`/admin/orders/:id/print`, print CSS hides the console chrome), not rendered as server PDFs: the browser shapes Bengali correctly with the site fonts, a PDF library would need embedded fonts and a renderer. Revisit if invoices must be emailed as attachments.
- **D-35 Signed tracking links are stateless**: token = first 22 base64url chars of HMAC-SHA256 over `NUMBER|phone`, keyed by a key derived from `ACCESS_SECRET`. The link shows exactly what number + phone tracking shows. Rotating `ACCESS_SECRET` retires all links. `Referrer-Policy: strict-origin-when-cross-origin` keeps the token out of third-party referrers.
- **D-36 Staff notes are timeline events** (`type = 'NOTE'`), so they inherit the append-only trigger; the customer view filters them out.

### Phase 5 decisions
- **D-37 Purchases are cost data**: listing, reading and recording them needs `inventory.manage` **and** `products.costs`. Suppliers alone need only inventory permissions.
- **D-38 Cost price is a moving average**, recomputed per purchase line in the receiving transaction: (old cost × stock before + unit cost × qty) / (stock before + qty), rounded once to 2 dp; with no earlier cost or no stock, the price just paid. Every change is audited with old/new values.
- **D-39 Lots are optional per product** (`Product.trackBatches`, stocked products only). Stock outside any lot is allowed (stock from before tracking was switched on; returned goods). A sale takes non-expired lots FEFO first, then unbatched stock; if only expired lots could cover it, the sale is refused. When stock falls outside a sale (adjustment, stock take), lots shrink expired-first. A deferred constraint trigger enforces Σ remaining ≤ stockQuantity at commit.
- **D-40 A stock take commits all-or-none against the figure each line was counted on**: saving a count re-reads the system figure; commit compare-and-sets each counted line on it and rolls back everything, naming the SKUs, if any moved since. Uncounted lines are left alone.
- **D-41 Reviews: the words are the customer's, the decision is ours.** Staff can only publish or take down a review, never edit it (database trigger). The product's rating is a stored aggregate of approved reviews, recomputed in the moderation transaction, so listings never compute it per request. "Verified purchase" is derived from a received order, not claimed. Public pages show first name + initial only.
- **D-42 Back-in-stock is a sweep, not a hook, and is a requested message, not marketing.** Stock comes back through purchases, adjustments, cancellations, returns and stock takes; a sweep over armed alerts catches all of them without touching each path. Each request is sent once (compare-and-set on `subscribedAt`; outbox key per request). Because the customer asked for it, it needs no promotional consent; it is signed-in only until guest consent exists (M-37). Recently viewed stays in the browser: no server record of browsing.
- **D-43 An inquiry is a lead.** The design had `Inquiry` and `Lead` as two tables; built as one (`Lead.source = WEBSITE` for the form), because staff work both the same way and a second table would only be copied into the first. A lead is converted by linking the order it became, never by choosing a status, so "converted" always points at a real order. Bot submissions are accepted and dropped (honeypot) so a bot learns nothing.
- **D-44 One gate for promotions: `ConsentService`.** A promotion goes to an address only if the latest `MarketingConsent` row for that channel and address is GRANTED; there is no other flag (the subscriber row tracks only the opt-in handshake). Grants come only from a confirmed double opt-in or a verified account address, never from checkout by default. Every promotional email carries the signed unsubscribe link. Transactional messages (orders, a requested back-in-stock alert) do not consult consent.
- **D-45 Basket reminders are promotions.** They go only to signed-in customers with a GRANTED consent (D-44), are off by default, capped (≤3) and stop after a set number of days. A send is claimed by inserting a unique `(cartId, cartUpdatedAt, sequence)` row before notifying, so concurrent sweeps cannot double-send and fresh basket activity starts a new sequence. Basket activity is `Cart.updatedAt`, touched by every item change in the same transaction. "Recovered" means an order placed within 7 days of a reminder; it is a CRM figure, never revenue.
- **D-46 Segments are computed, tags are stored.** A segment is a rule over order, payment, refund, return and basket history, evaluated in one SQL statement (`customer.repository.ts`) on every read with thresholds from settings; nothing is cached, so a segment never disagrees with the orders behind it. "Spent" is money received (PAID payments less COMPLETED refunds), the same rule as revenue. Tags are what staff know that the data does not ("corporate", "wholesale"); one per case-insensitive name. A saved custom segment (P2) would be a stored filter over these, not a stored list.
- **D-47 A campaign is a timed price effect on a collection.** The collection already is a landing page (translations, image, SEO, product list, its own visibility window), so a campaign adds only *how much off* and *when*. `PricingService` stays the one place prices are decided: it caches switched-on campaigns that have not ended (upcoming ones too) and compares their window with the time of each pricing call, so a sale starts and ends on the second without a job; it reloads on every campaign or collection change and every 60 s (other instances). Overlaps resolve to the lowest price for the customer, never stacked. Order lines record the campaign that priced them (attribution for M-43), which also makes a used campaign undeletable.
- **D-48 Browser events describe behaviour; the server records money.** `purchase`, `refund`, `generate_lead`, `subscribe_newsletter` can only be written by the server, from the real order/refund/lead/subscription, so no browser can inflate revenue or leads. Traffic is named once, on the server (`attribution.ts`): UTM wins, then the referrer (search → organic, social, referral), else direct; the last touch is replaced only by a touch that says something, never by direct. Ids are random per browser and stored as keyed hashes; GPC/DNT turn collection off. Reports join funnel steps by the hashed visitor key and filter by the order's last-touch source/campaign.
- **D-49 A report figure carries its definition, and figures with different clocks are never merged.** Placed counts orders by `placedAt`; paid and money received count payments by the payment's own date; refunds by `completedAt`; delivered by the first DELIVERED event. Revenue is money received (PAID − COMPLETED refunds) in the period, not order value, so a day with only a refund is negative and the page shows it below the baseline. Every total, column and CSV comes from the same queries in `report.repository.ts`, so the sources table adds up to the headline; the definitions are served with the numbers (`DEFINITIONS` in `report-range.ts`) and shown beside each figure, so the console and the CSV never describe a number differently. Browser counts (visitors) and order counts are different units: the funnel never divides one by the other; the conversion rate is a separate figure and is withheld when tracking clearly does not cover the period.
- **D-50 Third-party tags are deploy configuration, consent-gated and blind to people.** Their ids are build-time env, not settings, because the CSP that admits them is static (D-12) and fixed at build; a vendor's origins are in the CSP only when its id is set. They load only after an explicit choice (analytics → GA4/GTM, marketing → Pixel); GPC/DNT means no tags and no question. They are never the source of truth (D-23): they get our events after the fact, with product ids and clean addresses only, and a page whose address belongs to a person never loads or informs them. GTM is the one hole we cannot close from code: tags added inside a container read the page themselves, so the owner must keep that container to tags that respect Consent Mode, and add their origins to the CSP.
- **D-51 Content is typed blocks of plain text, never HTML.** A page or post is a list of blocks (heading, paragraph, list, quote, image, link, FAQ) per language; the API cleans them (`content-rules.ts`: known types and fields only, links site-relative or https, images only from our own bucket with alt text) and the storefront renders them as React text. There is therefore no sanitiser to keep correct and no way for content to carry script, styles or trackers. Pages and posts share one slug namespace that excludes storefront route names; draft/scheduled/live is `status` + `publishAt`, so scheduling needs no job. The homepage is a fixed set of sections that staff order and switch, not a page builder; banners supply its hero and offers. Redirects are consulted only where the shop would otherwise 404, so they can never hide a live page, and they refuse chains and loops.
- **D-52 Operations endpoints are outside the API and its envelope.** `/metrics` joins `/health` outside `/api/v1`, so the storefront's `/backend` proxy can never reach it, and it answers Prometheus text, the one route without `sendResponse` (Prometheus reads nothing else). It exists only when `METRICS_TOKEN` is set and answers 404 to a wrong token, so it is invisible without one. Instruments are module-level (`src/common/metrics.ts`) so a metric never changes a constructor; labels are fixed sets (route *pattern*, status class), never a value taken from the request. Every sweep runs through `runJob`/`jobFailed`, which logs and counts and never rethrows: a timer's rejected promise is an unhandled rejection, which ends a Node process.
- **D-53 Raw visits are kept 13 months; reports never mix raw and folded figures.** Older events are folded into Dhaka-day totals (`analytics_daily`) and deleted, one day per transaction. Daily distinct visitors cannot be added into distinct visitors over a range, so the report's visitor steps count raw events only, from the raw-window start, and say so (`visitorsCountedFrom`); the conversion rate is withheld for such a range. The clamp applies whether or not the sweep has run yet, so the figures do not change when it does.
- **D-54 An instance at capacity or without its database says so at once: 503 with `Retry-After`, never a queue and never a 500.** A cap on requests in flight (`MAX_IN_FLIGHT`, writes 25 % above reads, health and metrics exempt) turns the excess away before it touches the database, because an unbounded queue made a 1.5× spike into an outage that outlasted it (M-47). Every way a lost database connection surfaces (Prisma codes, pg driver messages, Postgres `57P0x`, socket errors) maps to the same 503, logged as one line without a stack; such a request did nothing, so the client may retry (orders by their idempotency key). A waiting room (M-49) is not built: shedding plus scaling out is enough until a flash sale says otherwise.
- **D-55 A console change reaches the storefront at once: the API tells it which cache tags went stale.** Storefront reads are cached for minutes under four tags (`catalogue`, `content`, `reviews`, `settings`). A controller or route names the tags it affects with `@Revalidates(...)`; after a successful mutation a global interceptor hands them to `RevalidationService`, which batches 250 ms and POSTs them to the web app's `/api/revalidate` with a shared secret, after the response and never failing it. The route calls `revalidateTag(tag, { expire: 0 })`: the next visitor waits for fresh data instead of seeing the old price once more (console changes are rare; the cost is one slow request per tag). Declared on the route, not called from services, so services stay free of web concerns and a new console route is one decorator. Orders do not revalidate (R-22); several web instances need tag coordination first (R-21).
- **D-56 The response envelope always carries `data`; `null` means none.** `sendResponse` wrote `data: x || null || undefined`, which dropped the key for null and turned `0`, `false` and `""` into nothing; the frontend's `unwrap` then returned the whole envelope as if it were the record (a customer with no review saw "Your review: NaN stars"). Now `data: x ?? null`, and `unwrap` treats an envelope without `data` as null rather than as data.
- **D-57 Hold is a flag the status rules read, and it never reaches the customer.** Three nullable columns with an all-or-none check, not a status, so the status map and reports stay as they are (D-10). The rule lives beside the map (`HOLDABLE`, `ALLOWED_WHILE_HELD`, `canMove`), the console is offered only the allowed moves, and the repository's compare-and-set includes `heldAt IS NULL`, so a hold placed while someone else is moving the order still wins. The customer view now drops hold fields, `HOLD_*` events and the analytics keys (`visitorKey`, `attribution`) that `...order` used to pass through.

## 5. Deviations from the master prompt

| Prompt said | We do | Reason |
|---|---|---|
| Monorepo `apps/*`, `packages/*` | Sibling `nasch-backend`, `nasch-frontend` | Owner: follow Xecom. Scaffolds already exist this way. |
| TanStack Query + Zustand | Redux Toolkit + RTK Query | Xecom. One cache, one auth store. |
| BullMQ + Redis queues | DB outbox + scheduler | D-14. |
| `StockReservation` table, reserved quantity | Claim at placement + expiry sweep | D-08. |
| `OrderAddressSnapshot` | Address rows are immutable once used by an order | Xecom D-50; equivalent guarantee, no copy. |
| `ON_HOLD`, `FAILED`, `PARTIALLY_REFUNDED`, `REFUNDED` as order statuses | Hold flag; payment statuses; failed online payment leaves the order PENDING until expiry/cancel | D-10; keeps fulfilment and payment orthogonal (prompt §8.1 also demands this). |
| CAPTCHA/Turnstile everywhere | Turnstile on OTP request, register, contact/lead forms, and after N failures | Cost/friction vs value; configurable. |
| Phase 5 introduces inventory | Inventory *core* (claim + movements) ships with checkout in Phase 3; lots/suppliers/POs in Phase 5 | Order placement cannot exist without the atomic claim. |
| Many P3 items (waiting room, loyalty, BI exports, WhatsApp broadcast) | Documented, designed, **deferred** behind flags | Prompt §17.3: "do not implement … before measured". |

## 6. Where truth lives

| Concern | Authority |
|---|---|
| Order status transitions | `order/order-status.ts` |
| Price of a line / cart / order | `pricing/pricing.service.ts` (+ `pricing-rules.ts`) |
| Delivery charge | `shipping/shipping-rules.ts` via `DeliveryPricingService` |
| Coupon validity and discount | `coupon/coupon-rules.ts` |
| Purchasability (published, limits, lead time, capacity) | `product/purchase-rules.ts`, `production/capacity-rules.ts` |
| Permissions | `team/permissions.ts` |
| Money maths | `utils/money.ts` |
| Settings keys | `setting/setting-registry.ts` |
| Courier/payment status words | `courier/courier-status.ts`, `payment/gateway-status.ts` |

## 7. Technical debt / known unknowns

See `OPEN_ITEMS.md`. Headline items: `cacheComponents` vs CSP nonce vs i18n (R-01); Neon cold-start latency
and connection limits (R-02); SMS provider and DLT-style sender registration (Q-02); bKash/Nagad merchant
onboarding gates real sandbox testing (R-04).
