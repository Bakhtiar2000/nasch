# System Architecture

Decisions are numbered (D-xx) in `PROJECT_CONTEXT.md`. This document describes the shape; that one explains why.

## 1. Applications

| App | Role | Stack |
|---|---|---|
| `nasch-backend` | Single source of truth for business rules, auth, data, integrations, scheduled work | NestJS 11, Prisma 7, Neon PostgreSQL, S3, Nodemailer, `@nestjs/schedule`, optional Redis (throttler store) |
| `nasch-frontend` | Customer storefront + account + tracking + admin console | Next 16 App Router, React 19, Tailwind 4, shadcn/ui (customised), RTK Query, RHF + Zod, framer-motion |

The frontend never recomputes price, stock, discount, shipping or payment state. It renders what the API
returns and sends intent (add this variant, place this order). Zod schemas mirror DTO *shape* for
instant feedback; the API remains the validator.

## 2. Repository layout (target)

```
Nasch/
├── CLAUDE.md                     rules for every session
├── docs/                         this documentation set
├── .github/workflows/ci.yml      one workflow, one job per app (+ e2e)
├── docker-compose.yml            postgres, redis, minio, mailpit (dev); prod compose in infrastructure/
├── infrastructure/
│   ├── docker/                   Dockerfiles, prod compose
│   ├── caddy/ (or nginx/)        reverse proxy, TLS, compression, /backend routing
│   └── scripts/                  backup, restore-drill, healthcheck
├── nasch-backend/
│   ├── prisma/
│   │   ├── schema.prisma         generator + datasource only
│   │   ├── models/*.prisma       one file per domain (see DATABASE_DESIGN.md)
│   │   ├── migrations/
│   │   └── seed.ts, seed-dev.ts, qa-guard.ts
│   ├── prisma.config.ts          schema: 'prisma', url: DIRECT_URL (migrations)
│   └── src/
│       ├── main.ts, app.module.ts, app.setup.ts, swagger.ts, logging.ts, sentry.ts
│       ├── prisma/               PrismaService (pg adapter, GLOBAL_OMIT), PrismaModule
│       ├── common/               pagination dto, slug, select-fields, throttle, upload, env.validation, redact, locale
│       ├── error/                GlobalErrorHandlerFilter, prisma-error
│       ├── guard/                AuthGuard, permission.guard (Can/CanAny/OwnerOnly), optional-auth
│       ├── lib/                  storage.service, integration-config.service, secret-box
│       ├── utils/                money, sendResponse, calculatePagination
│       ├── generated/prisma/     (git-ignored)
│       └── main/<module>/        controller · service · repository · dto · module · *-rules.ts · *.spec.ts
└── nasch-frontend/
    ├── app/
    │   ├── (storefront)/         home, shop, c/[slug], p/[slug], collections, search, cart, checkout, blog, pages
    │   ├── (account)/            profile, orders, addresses, wishlist, reviews
    │   ├── (auth)/               login, register, otp, forgot/reset password
    │   ├── (admin)/admin/…       console (permission-gated)
    │   ├── track/                public order tracking
    │   ├── @seo/, robots.ts, sitemap.ts, global-error.tsx, not-found.tsx
    ├── components/ {ui, layout, storefront, product, cart, checkout, account, tracking, admin}
    ├── redux/ {api/baseApi.ts, features/<domain>/*Api.ts + slices}
    ├── lib/ (*.schema.ts, api-base, csp, csv, theme/tokens, utils)
    ├── hooks/, types/, constants/, route/, messages/{bn,en}.json, proxy.ts
```

## 3. Backend modules (target) and dependencies

Grouped by phase (build order in `IMPLEMENTATION_ROADMAP.md`). Arrow = "depends on / imports the service of".

```mermaid
flowchart TD
  subgraph F[Foundation]
    CFG[config/env] --> PRISMA[prisma]
    PRISMA --> AUDIT[audit]
    PRISMA --> SETTING[setting]
    LIB[storage + secret-box]
    AUTH[auth] --> USER[user/profile/address]
    AUTH --> TEAM[team: roles, permissions]
    LOC[locations]
    USER --> LOC
  end
  subgraph C[Catalogue]
    CAT[category] --> PT[product-type/attribute]
    PT --> PROD[product + variant]
    PROD --> COLL[collection]
    PROD --> SEARCH[search]
    PROD --> LIB
  end
  subgraph X[Commerce]
    PRICE[pricing] --> PROD
    COUPON[coupon] --> PRICE
    CAMP[campaign] --> PRICE
    SHIP[shipping/delivery pricing] --> LOC
    CART[cart] --> PRICE
    CART --> COUPON
    INV[inventory core] --> PROD
    PROD_CAP[production capacity] --> PROD
    ORDER[order + checkout] --> CART
    ORDER --> SHIP
    ORDER --> INV
    ORDER --> PROD_CAP
    ORDER --> USER
  end
  subgraph O[Operations]
    PAY[payment + gateways] --> ORDER
    REFUND[refund + return] --> PAY
    REFUND --> ORDER
    NOTIF[notification outbox] --> USER
    TRACK[tracking] --> ORDER
    COUR[courier + shipment] --> ORDER
    LOTS[batches/suppliers/purchases] --> INV
  end
  subgraph G[Growth]
    REVIEW[review] --> ORDER
    WISH[wishlist] --> PROD
    CRM[leads, inquiries, segments] --> USER
    NEWS[newsletter + consent] --> USER
    ABAN[abandoned cart] --> CART
    ANA[analytics events + reports] --> ORDER
    CMS[content/pages/blog/banners] --> LIB
  end
  ORDER -.event.-> NOTIF
  PAY -.event.-> ORDER
  ORDER -.event.-> ANA
  ORDER -.event.-> ABAN
```

Rules of the map:

- Dependencies point down the layers: Foundation ← Catalogue ← Commerce ← Operations ← Growth. A lower layer
  never imports a higher one. `ORDER` knows nothing about `REVIEW`; `REVIEW` asks `ORDER` whether a
  purchase exists.
- Cross-module calls go **service → service**, never to another module's repository. Shared reads (e.g.
  "is this product purchasable") sit in a pure rules file both import.
- Cyclic risk pairs are resolved by an in-process event or a pure rule file, not `forwardRef`:
  order↔payment (payment settle calls `OrderService.markPaid`; order never imports payment services — it
  emits `order.placed`, and checkout orchestrates), order↔inventory, order↔notification.
- Domain events: Nest `EventEmitter2` for in-process, **after-commit** reactions (notification, analytics,
  abandoned-cart close). Anything that must not be lost (an email, a webhook retry) goes to its outbox table
  inside the originating transaction. No event sourcing.

## 4. Request lifecycle

```
HTTP → helmet/cookie-parser → HttpLoggerMiddleware (redacted) → Throttler (named, Redis-backed when REDIS_URL)
     → LocaleMiddleware (Accept-Language / ?lang → request locale)
     → AuthGuard (DB row → user, role, permissions) → Can('x.y') → ValidationPipe (whitelist, forbidNonWhitelisted)
     → Controller → Service (rules, transactions) → Repository (Prisma) → sendResponse
     → AuditInterceptor (generic) | error → GlobalErrorHandlerFilter (envelope; Sentry for 5xx)
```

## 5. Key flows

**Order placement** (one DB transaction; module `order`, orchestrating, see `ORDER_LIFECYCLE.md`):
validate customer/guest → resolve address (reuse or add, never update) → `DeliveryPricingService` quote
(before any write) → `PricingService` reprice every line server-side (campaign/sale) → coupon validate →
purchase rules (published, min/max, lead time, cut-off, capacity) → **claim stock** (`updateMany … gte`;
FEFO lots if flagged) + `StockMovement(SALE)` → create `Order` + `OrderItem` snapshots (price, name, SKU,
options, tax) + `OrderEvent` + `Payment(UNPAID|PENDING)` → commit → after-commit: notification, analytics,
close abandoned-cart. Idempotency: client `Idempotency-Key` header stored on the order with a unique
constraint; a replay returns the original order.

**Online payment**: create order → `POST /payments/:orderId/initiate` → adapter creates gateway session →
browser redirected → gateway calls IPN (server) and redirects browser (hint only) → both paths run the same
`settle()`: validate with gateway server-to-server, check amount/currency/order, conditional UPDATE
(`status in (UNPAID,PENDING)` → `PAID`) so a racing IPN + redirect settles once; the winner sends the receipt.

**Notification**: `notify({key, userId|contact, type, locale, data})` writes the in-app notice +
delivery rows in the caller's transaction; the scheduler claims due rows, renders the template in the
recipient's locale, sends via the channel adapter, retries with backoff, dead-letters after N.

**Storefront rendering**: public catalogue pages are Server Components calling the API (`serverApiUrl()`),
revalidated by tag (`products`, `product:{slug}`, `content`). Price/stock *at checkout* are never from a
cached page — the cart and checkout always re-quote. Account/admin/tracking pages are never cached publicly.

## 6. Cross-cutting

| Concern | Approach |
|---|---|
| Caching | Next tag cache for public catalogue/content; backend in-process cache + optional Redis for settings, nav, facets. Invalidate on product/price/inventory/content writes. Never cache user/order/payment/admin responses. |
| Rate limiting | `common/throttle.ts` — one named throttler; per-route overrides (auth, OTP, search, cart, checkout, tracking, review, forms, newsletter). Redis store when `REDIS_URL`. 429 + `Retry-After`. Gateway callbacks exempt. |
| Observability | Structured JSON logs (request id), `/health`, `/health/ready`, Sentry (5xx only, no bodies), Prometheus `/metrics` behind `METRICS_TOKEN` (M-48, D-52; alert rules in `nasch-backend/ops/`); OpenTelemetry optional. |
| Scheduled work | `@nestjs/schedule` in the API process, each sweep claim-based so multiple instances are safe: notification outbox, unpaid-order expiry, abandoned-cart detection, courier sync fallback, lot-expiry alerts, audit retention, scheduled content publishing. A separate `worker` container runs the same image with `RUN_SCHEDULERS=true` and the API with `false` once traffic warrants. |
| Feature flags | Settings registry keys, default off (loyalty, waiting room, WhatsApp, multi-location). |
| Localization | Request locale from `Accept-Language`/`?lang`; translated reads join `*_translations` with bn→en fallback; responses carry the resolved locale. |

## 7. Frontend architecture

- **Route groups**: `(storefront)`, `(account)`, `(auth)`, `(admin)`; admin layout checks permission server-side and shows a permission-denied state.
- **Data**: server components fetch via `serverApiUrl()`; client interactivity (cart drawer, filters, forms, admin tables) uses RTK Query slices under `redux/features/<domain>/`.
- **Design tokens** in `globals.css` `@theme` (cocoa `#39251F`, cream `#F4EBDD`, caramel `#B87950`, biscuit `#D8BDA4`, burgundy `#7A343D`, sage `#89917A`), radii, shadows, spacing, z-index and motion durations. shadcn components are copied into `components/ui` and restyled; the storefront must not look like the default dashboard kit. Contrast is checked by a test (like Xecom's `storefront-contrast.test.ts`) — caramel on cream is **below 4.5:1** for body text, so caramel is accent/large-text/border only.
- **Fonts**: local font files via `next/font/local` (DM Serif Display or Cormorant for display, DM Sans body, Inter for admin data, Noto Sans Bengali) — no build dependency on Google Fonts.
- **Accessibility**: keyboard-reachable mega menu, focus-trapped dialogs/drawers (Radix), `prefers-reduced-motion` honoured by every animation, visible focus ring, semantic landmarks.
- **Every interface has loading / empty / error / success / disabled / permission-denied states**; skeletons only while real requests are in flight.

## 8. Infrastructure summary (detail: `DEPLOYMENT.md`)

Neon (pooled + direct URLs, branch per PR/dry-run), S3-compatible bucket + CDN, Docker images for API and web,
Caddy (or nginx) in front, Redis optional, Mailpit/MinIO/Postgres in dev compose, GitHub Actions CI,
Sentry. Backups: Neon point-in-time restore + scheduled `pg_dump` to object storage, with a quarterly restore drill.
