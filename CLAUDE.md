# NASCH — Premium Confectionery E-commerce

A single-brand e-commerce platform for NASCH ("A Little Bite of Delight"):
chocolates, pralines, cookies, cakes, pastries, traditional sweets, gift boxes.
Launch market: Bangladesh (BDT ৳). The site runs in **English only** (D-72, owner, 2026-12-24).

Architecture is **modelled on `F:\ReturnHex\Xecom`** (the owner's reference
product). Where the original master prompt and Xecom disagree on *architecture*,
Xecom wins; where they disagree on *product requirements*, the prompt wins
(see `docs/PROJECT_CONTEXT.md` §Deviations).

- `nasch-backend` — NestJS 11, Prisma 7 + `@prisma/adapter-pg`, PostgreSQL on **Neon**, S3 storage (MinIO locally)
- `nasch-frontend` — Next.js 16 (App Router), React 19, Tailwind 4, shadcn/ui, RHF + Zod, Redux Toolkit + RTK Query
- Storefront **and** admin console live in `nasch-frontend` (`(storefront)` / `(admin)` route groups)

## Read these before changing anything

| File | Role |
|---|---|
| `docs/PROJECT_CONTEXT.md` | **living architecture memory** — layering, conventions, decisions (D-xx) and why. Authority when other docs disagree. |
| `docs/PROGRESS_TRACKER.md` | feature tracker: priority, status, dependencies, acceptance criteria, known issues |
| `docs/IMPLEMENTATION_ROADMAP.md` | phases, module list, build order |
| `docs/OPEN_ITEMS.md` | open risks, assumptions and questions |
| `docs/SYSTEM_ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `API_SPECIFICATION.md`, `ORDER_LIFECYCLE.md`, `SECURITY.md`, `DEPLOYMENT.md`, `LOAD_TEST.md`, `WEB_VITALS.md`, `RUNBOOK.md`, `SECURITY_REVIEW.md`, `PRODUCT_REQUIREMENTS.md` | reference |

Status vocabulary (tracker): **Not Started, In Progress, Blocked, Completed, Verified.**
*Completed* = built and unit-tested. *Verified* = works end to end against a real database
(and a gateway sandbox where payments are involved). A UI that exists is neither.

## Ground rules (carried over from Xecom, adapted)

- **Controller → Service → Repository, one direction.** Services never touch Prisma;
  controllers never touch repositories. Module = `<name>.controller.ts` / `.service.ts` /
  `.repository.ts` / `.dto.ts` / `.module.ts` under `src/main/<name>/`.
- **Every response goes through `sendResponse`** — `{ statusCode, success, message, meta, data }`.
  Errors go through `GlobalErrorHandlerFilter`. The frontend unwraps `.data`.
- **Validation lives in DTOs** (class-validator) on the backend and Zod schemas
  (`lib/*.schema.ts`) on the frontend. A new field needs both. Business rules live **only** in the backend.
- **A route names a permission, never a role**: `@UseGuards(AuthGuard, Can('orders.manage'))`.
  Permissions are one list (`src/main/team/permissions.ts`). The owner is never restricted; nobody
  grants more than they hold. Roles are rows, not enums.
- **Money is Prisma `Decimal` end to end**, through `src/utils/money.ts`. Never a JS float.
  Store currency explicitly. Round once, at the boundary.
- **Stock is claimed, never read-then-written**: `updateMany` with `stockQuantity: { gte: qty }`
  in the WHERE, assert `count === 1`. Every stock change writes a `StockMovement` **in the same
  transaction**. `SALE` movements are written only by the order transaction.
- **Payment is settled by the gateway, never by the browser.** A callback is a hint; nothing is
  PAID until the gateway validates server-to-server and amount + currency match.
- **What an order status may become is decided in one place**: `src/main/order/order-status.ts`.
  Status changes are compare-and-set. `RETURNED`/`REFUNDED` are never set by hand.
- **Revenue means money received** (`Payment.amount` where `PAID`, minus completed refunds).
  Placed, paid and delivered are three different metrics; never interchange them.
- **Reporting days are Dhaka days** (UTC+6). Stored timestamps are UTC.
- **An address an order used is never edited or deleted** — edits write a new row and archive the old.
- **Prices shown and charged come from one pricing service** (`PricingService`, includes campaign
  and sale pricing). Never price a line from `variant.price` in a path that charges or displays.
- **Cost price is omitted from every query** (`GLOBAL_OMIT`); only the admin product editor opts back in.
- **Email/SMS never fails an order.** All notifications go through `NotificationService.notify`
  (DB outbox, sent after the response, retried). Promotional messages need recorded consent.
- **Credentials live in `integrations` (AES-256-GCM, write-only through the API)**, never in settings
  that a public endpoint returns.
- **Audit is append-only** (trigger). Console changes get a generic entry via `AuditInterceptor`;
  money/price/status/role/setting changes call `AuditService.record` with changed fields only.
- **Uploads never touch local disk** — memory → signature check → S3 via `storage.service.ts`.
  Allow-list of types per field. Private files are served only by short-lived signed links.
- **Never log a URL without `redactUrl`.** Never log bodies, headers or cookies.
- **Health ≠ readiness.** `/health` never touches the DB; `/health/ready` does, with a deadline.
- **Migrations**: never `migrate dev` against a shared DB. Dry-run on a **Neon branch** or the local
  Docker DB, then `migrate deploy`, then drift check. Grep a migration for its own `BEGIN/COMMIT` first.
- **Seeds**: `db:seed` = reference data + one owner only (no fake catalogue). Development catalogue is
  `seed:dev` (guarded to localhost / non-production). Never seed fake products into production.
- **Frontend**: Server Components by default; client components only for interactivity. Use the
  Nasch design tokens (`bg-cream`, `text-cocoa`, …), not palette classes. No decorative buttons,
  no fake loading, no hardcoded product data in a shipped surface.
- **Frontend uses Next.js 16 with `cacheComponents`.** Read `nasch-frontend/node_modules/next/dist/docs/`
  for the relevant API before writing it (see `nasch-frontend/AGENTS.md`); do not rely on memory.
- **CI workflows live at the repository root** (`.github/workflows/`) — Actions ignores nested ones.
- **Do not commit or push unless asked.**

## Verify before claiming done

```bash
cd nasch-backend  && npx tsc --noEmit && npx eslint src test && npx jest --silent
cd nasch-backend  && npm run test:e2e        # local Docker Postgres, never Neon
cd nasch-frontend && npx tsc --noEmit && npm test && npx next build && npx eslint .
cd nasch-frontend && npm run test:ui     # browser suite: both apps built, local Docker; recreates nasch_ui
cd nasch-frontend && npm run test:vitals # lab web vitals (docs/WEB_VITALS.md); build with MEDIA_ORIGIN set
```

Never point e2e/QA at the Neon database. The QA guard refuses non-localhost hosts.
New tests sit beside the code as `*.spec.ts` (backend) / `*.test.ts` (frontend).
