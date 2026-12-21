# API Specification

Base: `/api/v1` (browser reaches it as `/backend/api/v1/*` through the Next proxy). Swagger at `/docs`
in development/test, generated from DTOs; this document fixes **conventions and the endpoint inventory**. Field-level
detail lives in the DTOs.

## 1. Conventions

**Success** `200/201`
```json
{ "statusCode": 200, "success": true, "message": "Products fetched successfully",
  "meta": { "pageNumber": 1, "pageSize": 20, "totalPages": 5, "totalCount": 93 }, "data": [ … ] }
```
**Error**
```json
{ "success": false, "message": "Quantity exceeds available stock", "statusCode": 409,
  "errorDetails": [ { "field": "items[0].quantity", "message": "…" } ], "path": "/api/v1/orders", "method": "POST" }
```
Status use: 400 validation · 401 unauthenticated · 403 permission · 404 missing record · 409 conflict/race/state
(P2002, stale status, stock) · 422 business-rule refusal with a code in `errorDetails[0].code` · 429 throttled (`Retry-After`).
Unmatched route answers exactly `API Not Found`; a service's "Order not found" is never rewritten to it.

- **Auth**: `Authorization: Bearer <access>`; refresh via HttpOnly `nasch_rt` cookie at `POST /auth/refresh` (`SameSite=Lax`, `Secure` outside dev). Cookie-authenticated mutations (`/auth/refresh`, `/auth/logout`) additionally require a same-origin `Origin` check (`assertSameOrigin`; a foreign Origin gets 403); Bearer-only routes are not CSRF-exposed.
- **Guest cart**: `X-Cart-Token` header (64 hex chars, chosen by the browser, stored hashed; never in the path). Built in Phase 3 — the paths below marked *(as built)* differ from the first draft.
- **Locale**: `Accept-Language: bn|en` or `?lang=`; responses include translated fields for that locale with bn→en fallback.
- **Idempotency**: `Idempotency-Key` header on `POST /orders` and `POST /payments/:orderId/initiate`.
- **Lists**: `pageNumber, pageSize (max 100), sortBy (allow-listed), sortOrder, searchTerm, fields (scalar only)` + resource filters. Public catalogue also `cursor`.
- **Money** is a decimal **string** (`"1250.00"`) with `currency`; the client never does arithmetic on it.
- **Dates**: ISO-8601 UTC timestamps; business dates `YYYY-MM-DD` (Dhaka).
- **Permissions**: column "Perm" below; `—` public, `auth` any signed-in customer, `owner-of` = caller must own the record (checked in the query).

## 2. Inventory (grouped; `P` = phase from the roadmap)

| Module | Endpoints (method path) | Perm | P |
|---|---|---|---|
| health | `GET /health` · `GET /health/ready` | — | 1 |
| auth | `POST /auth/register` · `/auth/login` · `/auth/otp/request` · `/auth/otp/verify` · `/auth/refresh` · `/auth/logout` · `/auth/logout-all` · `/auth/forgot-password` · `/auth/reset-password` · `/auth/verify-email` · `/auth/verify-phone` · `POST /auth/2fa/{enable,confirm,disable}` | — / auth | 1 |
| user | `GET/PATCH /users/me` · `GET/POST/PATCH/DELETE /users/me/addresses` (edit = archive+new) · `GET /users/me/sessions` · `DELETE /users/me/sessions/:id` | auth | 1 |
| team | `GET/POST /team/members` · `POST /team/invite` · `PATCH /team/members/:id/status` · `GET/POST/PATCH /team/roles` · `GET /team/permissions` · `POST /team/accept-invite` | `staff.manage` | 1 |
| locations | `GET /locations/{countries,divisions,districts,thanas}` (filter by parent) · admin: `PATCH …/:id` toggle deliverable | — / `settings.manage` | 1 |
| settings | `GET /settings/public` · `GET/PATCH /settings` · `GET/PUT /integrations/:key` (write-only secrets) | — / `settings.manage` | 1 |
| audit | `GET /audit-logs` (filters: actor, entity, action, range) | `audit.read` | 1 |
| uploads | `POST /uploads/image` · `/uploads/video` (multipart, allow-listed) · `GET /uploads/private/:id/link` | `products.manage`, `content.manage`, owner-of | 2 |
| category | `GET /categories` · `GET /categories/tree` · `GET /categories/:slug` · `POST/PATCH/DELETE /categories` | — / `products.manage` | 2 |
| product-type | `GET /product-types` · `/attributes` · `POST/PATCH …` | `products.manage` | 2 |
| product | `GET /products` (filters, sort, cursor) · `GET /products/facets` · `GET /products/:slug` · `GET /products/:id/related` · `POST /products/:id/view` · admin `POST/PATCH/DELETE /products` (variants synced in one transaction) · `PATCH /products/bulk-status` | — / `products.manage`; `products.costs` field-level | 2 |
| collection | `GET /collections` · `GET /collections/:slug` · admin CRUD | — / `products.manage` | 2 |
| search | `GET /search?q=` · `GET /search/suggest?q=` · `GET /search/popular` · `POST /search/click` · admin `GET /search/analytics` | — / `reports.read` | 2 |
| pricing | `POST /pricing/quote` (lines → priced lines, no side effects) | — | 3 |
| coupon | `POST /coupons/preview` · admin CRUD `/coupons` | — / `marketing.manage` | 3 |
| campaign | `GET /campaigns/active` · admin CRUD | — / `marketing.manage` | 3 / 7 |
| cart | `GET /cart` · `POST /cart/items` · `PATCH/DELETE /cart/items/:id` · `POST /cart/coupon` · `DELETE /cart/coupon` · `POST /cart/merge` · `GET /cart/estimate?thanaId=` | guest token / auth | 3 |
| shipping | `GET /shipping/quote?thanaId&cart` · `GET /shipping/slots?date` · admin CRUD methods, zones, bands, slots, blackout | — / `shipping.manage` | 3 |
| checkout/order | `POST /orders` (idempotent) · `GET /orders` (mine) · `GET /orders/:id` (owner-of) · `POST /orders/:id/cancel` (customer, status-gated) · admin `GET /admin/orders` · `GET /admin/orders/:id` · `PATCH /admin/orders/:id/status` · `POST /admin/orders/:id/{confirm,cancel,reject,hold,release,notes,assign,resend,replacement}` · `POST /admin/orders/bulk-status` · `GET /admin/orders/:id/{invoice,packing-slip}.pdf` | auth / `orders.*` | 3–4 |
| tracking | `POST /track` `{orderNumber, phone}` → customer-safe order + timeline | — (rate-limited) | 4 |
| payment | `GET /payments/methods` · `POST /payments/:orderId/initiate` · `GET/POST /payments/sslcommerz/{success,fail,cancel}` · `POST /payments/sslcommerz/ipn` · `POST /payments/bkash/{callback}` · `…/nagad/…` · admin `GET /admin/payments` · `POST /admin/payments/:id/{verify,record-cash}` · `GET /admin/reconciliation` | — (callbacks, no throttle) / `payments.*` | 4 |
| refund/return | `POST /orders/:id/returns` (owner-of, multipart evidence) · `GET /returns/mine` · admin `GET /admin/returns` · `POST /admin/returns/:id/{approve,reject,receive,inspect,refund,replace}` · `POST /admin/payments/:id/refund` | auth / `returns.manage`, `payments.refund` | 4 |
| notification | `GET /notifications` (mine) · `PATCH /notifications/:id/read` · admin `GET /admin/notifications/deliveries` · `POST …/:id/retry` · `GET/PUT /admin/notification-templates` | auth / `settings.manage` | 4 |
| inventory | `GET /admin/inventory` · `POST /admin/inventory/:variantId/adjust` · `GET /admin/inventory/movements` · `POST /admin/stock-take` · batches `GET/POST /admin/batches` · suppliers + purchases CRUD | `inventory.read/adjust/manage` | 3 core / 5 |
| production | admin CRUD `/capacity-rules`, `/blackout-dates` · `GET /production/availability?productId&date` (public) | — / `inventory.manage` | 5 |
| courier/shipment | admin `POST /admin/orders/:id/shipment` · `DELETE …/shipment` · `GET /admin/couriers` · `PUT /integrations/courier/:key` · `POST /couriers/:key/webhook` (verified by API) · `POST /admin/shipments/sync` | `shipping.manage` | 5 |
| review | `GET /products/:id/reviews` · `POST /products/:id/reviews` · `POST /reviews/:id/{vote,report}` · admin `GET /admin/reviews` · `POST /admin/reviews/:id/{publish,reject,respond}` | — / auth / `reviews.moderate` | 6 |
| wishlist | `GET/POST/DELETE /wishlist` | auth | 6 |
| crm | `POST /leads` (public, Turnstile) · `POST /inquiries` · admin `GET/PATCH /admin/leads` · `POST /admin/leads/:id/{activity,assign,followup,convert}` | — / `crm.manage` | 6 |
| marketing | `POST /newsletter/subscribe` · `GET /newsletter/confirm?token` · `GET/POST /newsletter/unsubscribe?token` · `POST /back-in-stock` · admin consent/suppression views, segments `GET/POST /admin/segments` | — / `marketing.manage` | 6 |
| abandoned-cart | `GET /cart/recover?token` · admin `GET /admin/abandoned-carts` · `POST …/:id/remind` | — / `crm.manage` | 6 |
| analytics | `POST /events` (batched, first-party) · admin `GET /admin/analytics/{overview,funnel,revenue,orders,products,customers,traffic}` · `GET /admin/reports/:type` (rows; CSV built in the browser) | — / `reports.read` | 7 |
| content | `GET /content/home` · `/pages/:slug` · `/blog` · `/blog/:slug` · `/faqs` · `/navigation` · `/banners` · admin CRUD + `POST …/:id/{publish,schedule}` · `GET …/preview?token` · redirects CRUD | — / `content.manage` | 8 |
| traffic (P3) | `GET /queue/status` · `POST /queue/join` · admin `PATCH /admin/queue` | — / `settings.manage` | 9 |

## 3. Rules every endpoint follows

1. DTO with `class-validator`, `whitelist` + `forbidNonWhitelisted`; unknown fields rejected.
2. Record ownership is enforced **in the query** (`WHERE id AND userId`), not after fetching.
3. A caller's `sortBy`/`fields`/filters are allow-listed; never interpolated.
4. Console routes: `@UseGuards(AuthGuard, Can('…'))`; `AuthGuard` first. No role-named guards.
5. Mutating console endpoints are audited (generic interceptor; changed-field detail for sensitive ones).
6. Responses never include `cost`, password hashes, token digests, gateway raw payloads, internal notes (customer side) or the synthetic guest email.
7. Public GETs may be cached; anything user-, order-, payment- or admin-scoped sends `Cache-Control: private, no-store`.
8. Every documented route is exercised by the route-existence sweep and the response-shape test, so the frontend can never call a route that does not exist.


## As built in Phases 2–3 (authority over the draft tables above)

| Area | Routes | Guard |
|---|---|---|
| catalogue (public) | `GET /categories` · `/categories/tree` · `/categories/:slug` · `GET /products` · `/products/facets` · `/products/:slug` · `GET /search/suggest|popular` · `POST /search/click` · `GET /collections` · `/collections/:slug` | — |
| catalogue (console) | `/admin/categories` · `/admin/attributes` · `/admin/attribute-options/:id` · `/admin/product-types` · `/admin/products` (GET/POST, `/:id` GET/PUT/DELETE=archive) · `/admin/collections` · `GET /admin/search/zero-results` | `products.view` / `products.manage` (`products.costs` for cost price) |
| integrations | `/integrations` (owner only; secrets write-only) | owner |
| cart | `GET /cart` · `POST /cart/items {variantId, quantity}` · `PATCH/DELETE /cart/items/:variantId` | optional auth + `X-Cart-Token` |
| checkout | `POST /checkout/quote {thanaId, couponCode?}` · `POST /orders` (requires `Idempotency-Key`; COD only) | optional auth |
| orders (customer) | `GET /orders` · `GET /orders/:orderNumber` · `POST /orders/:orderNumber/cancel` (PENDING only) · `GET /orders/track?number&phone` (guest, throttled) | auth / public |
| orders (console) | `GET /admin/orders` (`status`, `searchTerm`, paging) · `GET /admin/orders/:id` (with `nextStatuses`) · `PATCH /admin/orders/:id/status {status, note}` | `orders.view` / `orders.manage` (+`orders.cancel` to cancel) |
| coupons | `GET/POST /admin/coupons` · `PUT /admin/coupons/:id` | `marketing.manage` |
| delivery | `GET/POST /admin/shipping-rates` · `PUT/DELETE /admin/shipping-rates/:id` | `shipping.manage` |
| inventory | `GET /admin/inventory?low=` · `GET /admin/inventory/:variantId/movements` · `POST /admin/inventory/:variantId/adjust {expected, delta, reason}` | `inventory.view` / `inventory.adjust` |
