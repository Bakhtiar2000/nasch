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
- **D-16 `PricingService` is minimal in Phase 2** (`priceVariant`: price, compare-at, on-sale). Campaign/coupon pricing arrives in Phase 3 behind the same method.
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
