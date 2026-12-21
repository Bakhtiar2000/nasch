# Implementation Roadmap

Each phase ends with its acceptance gate **demonstrated**, not asserted. Per phase the loop is:
inspect → plan → schema (migration) → backend → frontend → connect → tests → tsc/eslint/jest → fix → docs → tracker → summary.
Per-feature detail and status: `PROGRESS_TRACKER.md`. Module numbers (M-xx) are stable ids used in tracker, commits and `docs/modules/`.

## Phases and modules

### Phase 1 — Foundation  *(acceptance: both apps run independently, migrations apply on Neon branch + local Docker, auth and permissions verified by tests and a live API run)*
| M | Module | Contents |
|---|---|---|
| M-01 | Platform foundation (backend) | Config + env validation (fail at boot), Prisma 7 + Neon (`PrismaService`, `GLOBAL_OMIT`), `sendResponse`, error filter + prisma-error, logging with redaction, Swagger plugin, throttler, `/health` `/health/ready`, `/api/v1` prefix, shutdown hooks + keep-alive, Dockerfile, root `docker-compose.yml` (Postgres, Redis, MinIO, Mailpit) |
| M-02 | Authentication | Register/login (phone, email), OTP (adapter + dev console sender), refresh sessions + rotation, password reset, verify, logout-all, login history, 2FA (TOTP) for staff |
| M-03 | Authorization & team | Permission catalogue, `TeamRole` rows + presets, guards `Can/CanAny/OwnerOnly`, team invite flow, `team-rules.ts`, `route-permissions.spec.ts` |
| M-04 | Users, profiles, addresses | Profile, address book with archive-on-edit, BD phone util |
| M-05 | Locations | Country/division/district/upazila seed (test-pinned), deliverable flags |
| M-06 | Audit + settings | Append-only audit (trigger), interceptor, `AuditService.record`, settings registry, `integrations` + `secret-box`, store settings |
| M-07 | Storage/uploads | S3 service (MinIO local), upload interceptor, signature checks, private bucket links |
| M-08 | Frontend foundation | Tokens/theme, local fonts, shadcn restyle (button, input, dialog, sheet, select, tabs, table, sonner…), RTK `baseApi` with refresh, auth pages, i18n skeleton (bn/en), layouts, error/not-found, `proxy.ts` (CSP + backend proxy) **proven against `cacheComponents`**, admin shell + permission gate, Vitest, ESLint, CI workflow |

### Phase 2 — Catalogue  *(acceptance: an admin manages categories, types, products, variants, media and collections; a customer discovers them through filters/search/PDP; unpublished items are invisible)*
| M-09 Category tree + translations | M-10 Product types & typed attributes | M-11 Products + variants + images (single-transaction save, default variant, purchase rules) | M-12 Collections | M-13 Search + facets + search analytics | M-14 Storefront catalogue UI (home skeleton, listing, PDP, filters, search overlay) | M-15 Admin catalogue UI |

### Phase 3 — Cart & checkout  *(acceptance: verified end-to-end COD order as guest and as account, concurrent-checkout test shows no oversell)*
| M-16 Pricing service | M-17 Coupons | M-18 Cart (guest/account/merge) | M-19 Shipping zones + delivery pricing | M-20 Inventory core (claim, movements, adjust, low stock) | M-21 Checkout + order placement (idempotent, capacity, snapshots) | M-22 Checkout UI + confirmation |

### Phase 4 — Orders, payments, notifications  *(acceptance: consistent state across normal, failed, duplicate and retry scenarios, against SSLCommerz sandbox)*
| M-23 Order lifecycle + admin order desk (queues, bulk, notes, invoice/slip PDF, CSV) | M-24 Payments (registry, SSLCommerz, COD settlement, reconciliation) | M-25 bKash | M-26 Nagad | M-27 Returns & refunds | M-28 Notifications (outbox, templates bn/en, email+SMS, in-app, admin bell) | M-29 Public tracking + account order history |

### Phase 5 — Inventory & fulfilment  *(acceptance: no overselling in concurrent tests; movements and lots auditable; courier status flows)*
| M-30 Lots/FEFO, expiry alerts | M-31 Suppliers, purchases, stock take | M-32 Production capacity, blackout, slots, lead time | M-33 Courier registry + Pathao + Steadfast, shipments, sync, COD settlement |

### Phase 6 — Customer & CRM  *(acceptance: a lead is captured, assigned, followed up and converted to an order)*
| M-34 Reviews (verified, moderated) | M-35 Wishlist, recently viewed, back-in-stock | M-36 Leads/inquiries | M-37 Newsletter + consent | M-38 Abandoned carts | M-39 Segments & tags | M-40 WhatsApp adapter (P2) |

### Phase 7 — Marketing & analytics  *(acceptance: real events produce auditable numbers; funnel reconciles to orders)*
| M-41 Campaigns/landing | M-42 Analytics events + attribution | M-43 Dashboard & reports | M-44 GA4/GTM/Meta (consent-gated) |

### Phase 8 — Content & localization  *(acceptance: admins change homepage/pages/blog/FAQ/SEO bn+en without code)*
| M-45 CMS (pages, blocks, banners, homepage sections, blog, FAQ, nav, redirects, schedule/preview) | M-46 Localization completion + SEO (sitemap, robots, JSON-LD, hreflang) |

### Phase 9 — Advanced operations  *(acceptance: load, reliability, security tests meet targets)*
| M-47 Load tests + caching/index tuning | M-48 Observability (Prometheus/Grafana/alerts) | M-49 Traffic controls; waiting room **only if justified (P3)** | M-50 Loyalty (P3) | M-51 Advanced reports/automation (P2/P3) |

### Phase 10 — Production readiness
Security review · Playwright e2e of the 20 prompt scenarios · gateway sandbox runs · backup **restore drill** · deployment verification ·
monitoring/alerts · RUNBOOK · QA sign-off. *(acceptance: every critical flow Verified; credentials configured; recovery documented)*

## Launch cut

**MVP launch = Phases 1–5 + M-34/M-37 + M-45 core + SEO (M-46)**: sell, pay, ship, track, notify, with content and reviews.
CRM, abandoned carts, analytics dashboards beyond the overview, WhatsApp, loyalty and the waiting room follow. This is a
recommendation to the owner (see `OPEN_ITEMS.md` Q-03), not a unilateral cut.

## Phase 1 plan (starts after docs are validated)

1. **Scaffold hardening** — `.gitignore` (stray hook file), align jest/ts-jest, add `docs/` index, root `README.md`, `.env.example`, root `docker-compose.yml` (Postgres 16 :5433, Redis, MinIO, Mailpit), CI skeleton.
2. **Backend core (M-01)** — install: `@nestjs/config @nestjs/swagger @nestjs/throttler @nestjs/schedule @nestjs/event-emitter @nestjs/jwt class-validator class-transformer helmet cookie-parser bcrypt prisma @prisma/client @prisma/adapter-pg pg @aws-sdk/client-s3 @aws-sdk/s3-request-presigner nodemailer ioredis @nest-lab/throttler-storage-redis sanitize-html` (versions mirrored from Xecom's lock, checked for compatibility with Nest 11 / Prisma 7). Write envelope, filter, logging, env validation, Prisma module, health, swagger, throttle; tests beside each.
3. **Schema v1** — `enums`, `user`, `location`, `system` (audit, settings, integrations, notification skeleton); first migration on a Neon **branch**; seed reference data + permissions + owner.
4. **Auth + team + user + locations + audit + settings + uploads** (M-02…M-07), each with controller/service/repository/dto/module and specs; route-permission spec; route-existence sweep script.
5. **Frontend foundation (M-08)** — read the bundled Next 16 docs first; install shadcn + deps; tokens, fonts, providers, baseApi, auth pages, admin shell; prove CSP+`cacheComponents`+i18n spike; Vitest + contrast test.
6. **Gate** — tsc/eslint/jest/next build clean; migrations apply on a Neon branch and local Docker; log in as owner, create a staff role/invite, call a guarded route as each; both apps start independently. Update tracker, then stop for review before Phase 2.
