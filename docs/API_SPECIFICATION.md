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
`data` is always present: `null` when there is nothing (a customer with no review of a product), and `0`, `false` and `""` arrive as
themselves (D-56). `meta` appears only on paged lists.
**Error**
```json
{ "success": false, "message": "Quantity exceeds available stock", "statusCode": 409,
  "errorDetails": [ { "field": "items[0].quantity", "message": "…" } ], "path": "/api/v1/orders", "method": "POST" }
```
Status use: 400 validation · 401 unauthenticated · 403 permission · 404 missing record · 409 conflict/race/state
(P2002, stale status, stock) · 422 business-rule refusal with a code in `errorDetails[0].code` · 429 throttled (`Retry-After`) · 503 busy or database unreachable (`Retry-After: 5`; the request did nothing, safe to retry —
an order retried with the same `Idempotency-Key` is never placed twice).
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
| metrics | `GET /metrics` (outside `/api/v1`) → Prometheus text, `Cache-Control: no-store`; not in Swagger; the only route without the JSON envelope (D-52) | `Authorization: Bearer <METRICS_TOKEN>`; 404 when unset or wrong | 1 |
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
| search | `GET /products?q=` (search is the product list with a query; there is no `GET /search`) · `GET /search/suggest?q=` · `GET /search/popular` · `POST /search/click` · admin `GET /admin/search/zero-results` | — / `reports.view` | 2 |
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
| order filters and queues (D-59) | `GET /admin/orders?status&held&searchTerm&paymentStatus&paymentMethod&districtId&from&to&minTotal&maxTotal` (Dhaka days, ≤ 366; totals as taka text; unknown keys 400) · `GET /admin/order-queues` → `[{id, name, filters, count, problem}]` (`count` null and `problem` set when the stored filters no longer apply) · `POST /admin/order-queues {name, filters}` (≥ 1 filter, name unique ignoring case and spacing → 409, ≤ 20) · `DELETE /admin/order-queues/:id` · `GET /locations/admin/districts` (every district with its division, switched off or not) | `orders.view` / `orders.manage` |
| orders (console extras) | `POST /admin/orders/:id/notes {note}` · `POST /admin/orders/bulk-status {ids[≤100], status, note?}` → `{updated, failed, results}` · `GET /admin/orders/export?from&to&status` (CSV file, Dhaka days, ≤ 93 days) | `orders.manage` / `orders.view` |
| COD cash | `POST /admin/orders/:id/cash {reference}` (SHIPPED or later, once) | `orders.manage` |
| order hold | `POST /admin/orders/:id/hold {reason}` (PENDING…READY_TO_SHIP, not already held) · `POST /admin/orders/:id/release {note?}` · list filter `GET /admin/orders?held=true`; `GET /admin/orders/:id` adds `holdReason`, `heldAt`, `canHold`, and `nextStatuses` narrowed to CONFIRMED/CANCELLED/REJECTED while held. 409 when held and asked to move on. Never in any customer view (D-57) | `orders.manage` |
| kitchen capacity | `GET/POST /admin/capacity-rules` · `PUT /admin/capacity-rules/:id` · `GET /admin/capacity-rules/:id/usage?from&to` · `GET/POST /admin/blackout-dates` · `DELETE /admin/blackout-dates/:id`; quote returns `needsDeliveryDate`, `deliveryDates`; `POST /orders` takes `deliveryDate` | `inventory.view` / `inventory.manage` |
| notifications | `GET /admin/notifications` · `POST /admin/notifications/:id/retry` | `notifications.manage` |
| lots | `GET /admin/inventory/batches?variantId&expiringWithinDays` · `POST /admin/inventory/batches/:id/write-off {quantity, type: EXPIRY\|DAMAGE, reason}` | `inventory.view` / `inventory.adjust` |
| suppliers | `GET /admin/suppliers?activeOnly` · `POST /admin/suppliers` · `PUT /admin/suppliers/:id` | `inventory.view` / `inventory.manage` |
| purchases | `GET /admin/purchases?supplierId&pageNumber&pageSize` · `GET /admin/purchases/:id` · `POST /admin/purchases {supplierId, invoiceNumber?, notes?, items[{variantId, quantity, unitCost, batchNumber?, manufacturedOn?, expiresOn?}]}` | `inventory.manage` + `products.costs` |
| stock takes | `GET /admin/stock-takes?status` · `GET /admin/stock-takes/:id` · `POST /admin/stock-takes {note?, variantIds?}` · `PUT /admin/stock-takes/:id/counts {lines[{variantId, counted}]}` · `POST /admin/stock-takes/:id/commit` · `/cancel` | `inventory.view` / `inventory.adjust` |
| returns (customer) | `POST /orders/:orderNumber/returns {reason, note?, items[{orderItemId, quantity}]}` · `GET /orders/:orderNumber/returns` | auth (own orders) |
| returns (console) | `GET /admin/returns?status=` · `GET /admin/returns/:id` (with `refundDue`) · `POST /admin/orders/:id/returns` · `POST /admin/returns/:id/approve {note?, refundDelivery?}` · `/reject {note}` · `/receive {items[{returnItemId, restock}]}` · `/complete {method?, reference?}` | `returns.manage` (+`payments.refund` when money is owed) |
| production | admin CRUD `/capacity-rules`, `/blackout-dates` · `GET /production/availability?productId&date` (public) | — / `inventory.manage` | 5 |
| courier/shipment | admin `POST /admin/orders/:id/shipment` · `DELETE …/shipment` · `GET /admin/couriers` · `PUT /integrations/courier/:key` · `POST /couriers/:key/webhook` (verified by API) · `POST /admin/shipments/sync` | `shipping.manage` | 5 |
| review | `GET /products/:id/reviews` · `POST /products/:id/reviews` · `POST /reviews/:id/{vote,report}` · admin `GET /admin/reviews` · `POST /admin/reviews/:id/{publish,reject,respond}` | — / auth / `reviews.moderate` | 6 |
| wishlist | `GET/POST/DELETE /wishlist` | auth | 6 |
| crm | `POST /leads` (public, Turnstile) · `POST /inquiries` · admin `GET/PATCH /admin/leads` · `POST /admin/leads/:id/{activity,assign,followup,convert}` | — / `crm.manage` | 6 |
| marketing | `POST /newsletter/subscribe` · `GET /newsletter/confirm?token` · `GET/POST /newsletter/unsubscribe?token` · `POST /back-in-stock` · admin consent/suppression views, segments: see *customers (console)* | — / `marketing.manage` | 6 |
| abandoned-cart | `GET /cart/recover?token` · admin `GET /admin/abandoned-carts` · `POST …/:id/remind` | — / `crm.manage` | 6 |
| analytics | `POST /events` — built (M-42): `{visitorId, sessionId (32 hex), touch?, events[≤20]: {name (12 browser events), path?, locale?, productId?, quantity?, searchTerm?, listName?}}` → 202 `{accepted}`; checkout body takes `attribution {visitorId, sessionId, first, last}` | — | 7 |
| reports (console) | `GET /admin/reports/overview?from=YYYY-MM-DD&to=YYYY-MM-DD&source=&campaign=` — built (M-43): Dhaka days, default last 30, ≤ 366, `from > to` → 400; `{range, filter, totals {ordersPlaced, ordersCancelled, orderValue, averageOrderValue, moneyReceived, paymentsReceived, refunds, paidOrders, delivered, newCustomers \| null}, series[day], funnel[{key, count, ofPrevious}], conversionRate (null when the range reaches past the raw window), visitorsCountedFrom (YYYY-MM-DD or null: visitor steps count only from that day, D-53), topProducts, sources, choices {sources, campaigns}, definitions}` · `GET /admin/reports/{sales,products,sources}.csv` (text/csv, same query) | `reports.view` | 7 |
| content | built (M-45): `GET /content/home` → `{sections:[{id,type,settings}], heroes[≤6], hero, promos[≤6], posts[≤6]}` (D-81: switched-on sections in order, settings re-checked; `hero` = `heroes[0]`) · `GET /content/footer` · `GET /content/pages/:slug` · `GET /content/posts?pageNumber` (12 per page, meta) · `GET /content/posts/:slug` → `{kind, slug, title, summary, blocks[], blocksLocale, coverUrl, publishedAt, updatedAt}` · `GET /content/redirect?path=` → `{toPath, permanent}` / 404 · `GET /content/sitemap` (live only) · `GET /content/page-banners` → `{[pageKey]: banner}` (first live PAGE banner per page, D-74) · `GET /content/menus` → `{header:[{label,href}], footer:[…]}` in the reader's language (D-58). Console: `GET/POST /admin/content` (`?kind=PAGE\|POST`), `GET/PATCH/DELETE /admin/content/:id` (409 when live), `POST /admin/content/:id/publish {publishAt?}`, `POST …/unpublish` · `GET/POST /admin/banners`, `PATCH/DELETE /admin/banners/:id` (placement `HERO`\|`PROMO`\|`PAGE`; `PAGE` needs a `pageKey` from `PAGE_BANNER_KEYS`, other placements store none) · `GET /admin/home-sections/types` (each type's label, group, description, `single`, fields) · `GET/PUT /admin/home-sections {sections:[{id,isActive}]}` (order and on/off, every section once) · `POST /admin/home-sections {type, settings, isActive}` (≤ 40 sections; a second hero → 409) · `PUT /admin/home-sections/:id {settings?, isActive?}` · `DELETE /admin/home-sections/:id`; settings are checked against the type's fields and a problem names the field (D-81) · `GET/POST /admin/redirects`, `DELETE /admin/redirects/:id` (no chains/loops, 409 duplicate) · `GET/PUT /admin/menus/:menu` (`header`\|`footer`) `{items:[{labelBn,labelEn,href}]}`, ≤ 12, saved whole; a problem names the row ("Link 2: …"). Preview is in the console (same renderer), no token | — / `content.manage` | 8 |
| popup | built (D-75): `GET /content/popup` → the live pop-up or null: `{id, version, title, body (RichDoc), imageUrl, imageAlt, ctaLabel, ctaHref, couponCode, pages HOME\|ALL, trigger DELAY\|SCROLL\|EXIT, triggerValue, frequency ONCE\|SESSION\|DAILY}`. Console: `GET/POST /admin/popups`, `PUT/DELETE /admin/popups/:id` (the whole pop-up each save; body cleaned by `cleanRichDoc`, ≤ 2000 characters; a button needs a safe address; an own-media picture needs alt text; coupon code 3–40 letters/digits/hyphens, stored upper case; DELAY 0–120 s, SCROLL 5–100 %; state changes audited) | — / `content.manage` | 8 |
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


## As built in Phases 2–5 (authority over the draft tables above)

| Area | Routes | Guard |
|---|---|---|
| catalogue (public) | `GET /catalogue/sitemap` (slugs + `updatedAt` of public products, categories, live collections) · `GET /categories` · `/categories/tree` · `/categories/:slug` · `GET /products` (`?badge=BEST_SELLER|NEW_ARRIVAL|LIMITED_EDITION|GIFT_PICK` filters by shop label, D-73; cards carry `badges[]`) · `/products/facets` · `/products/:slug` · `GET /search/suggest|popular` · `POST /search/click` · `GET /collections` · `/collections/:slug` | — |
| catalogue (console) | `/admin/categories` · `/admin/attributes` · `/admin/attribute-options/:id` · `/admin/product-types` · `/admin/products` (GET/POST, `/:id` GET/PUT/DELETE=archive) · `/admin/collections` · `GET /admin/search/zero-results` | `products.view` / `products.manage` (`products.costs` for cost price) |
| reviews | `GET /products/:slug/reviews?pageNumber` (approved only, 10 a page; `data: {reviews, summary: {average, count, distribution}}`; author = first name + initial) · `GET /products/:slug/reviews/mine` · `POST /products/:slug/reviews {rating 1–5, title?, body 10–2000}` (409 if already reviewed; throttled) | public / auth |
| reviews (console) | `GET /admin/reviews?status&pageNumber` · `POST /admin/reviews/:id/moderate {status: APPROVED or REJECTED, note}` (note required to reject; 409 on a stale or disallowed change) | `reviews.moderate` |
| wishlist | `GET /wishlist` (cards) · `GET /wishlist/ids` · `PUT /wishlist/:productId` · `DELETE /wishlist/:productId` (both return the ids) | auth |
| stock alerts | `GET /stock-alerts` (variant ids waiting) · `PUT /stock-alerts/:variantId` (409 if in stock or made to order) · `DELETE /stock-alerts/:variantId` | auth |
| recently viewed | `GET /products/recent?slugs=a,b` (≤ 12; order kept; unpublished skipped) | public |
| inquiries | `POST /inquiries {topic, name, phone, email?, company?, message, eventDate?, quantity?, budget?, website(honeypot)}` → `{received, reference}` (throttled 3/min) | public |
| leads (console) | `GET /admin/leads?status|scope=open&mine&overdue&q&pageNumber` · `GET /admin/leads/summary` · `GET /admin/leads/assignees` · `POST /admin/leads` (+`source`) · `GET /admin/leads/:id` (history, `nextStatuses`, `canConvert`) · `PATCH /admin/leads/:id/status {status, note?, lostReason}` · `POST /admin/leads/:id/assign {userId|null}` · `POST /admin/leads/:id/notes {type: CALL|NOTE, note, nextFollowUpAt?}` · `POST /admin/leads/:id/convert {orderNumber}` | `crm.manage` |
| newsletter | `POST /newsletter/subscribe {email, website(honeypot)}` (same answer always; throttled) · `POST /newsletter/confirm {token}` (410 if expired/used) · `POST /newsletter/unsubscribe {email, token}` (signed link; idempotent) | public |
| marketing preferences | `GET /users/me/marketing` · `PUT /users/me/marketing {email?, sms?}` (409 for an unverified or missing address) | auth |
| campaigns (console) | `GET /admin/campaigns` · `POST /admin/campaigns` · `PATCH /admin/campaigns/:id` · `DELETE /admin/campaigns/:id` (409 once an order used it). Public: none of its own — `GET /collections/:slug` carries `campaign: {discountType, discountValue, endsAt} \| null`; product variants carry `saleEndsAt` | `marketing.manage` |
| customers (console) | `GET /admin/customers?q&segment&tagId&sort&pageNumber` (`data: {rows, counts}`) · `GET /admin/customers/:id` · `GET /admin/customers/export` (CSV, same filters) · `PUT/DELETE /admin/customers/:id/tags/:tagId` · `GET/POST /admin/customer-tags` · `DELETE /admin/customer-tags/:id` | `customers.view` (+`customers.export` to export; `customers.manage` to tag) |
| abandoned baskets | `GET /admin/abandoned-carts?pageNumber` (`data: {enabled, rule, last30Days, rows}`); rule edited through `PATCH /settings` (`cartReminder.*`) | `crm.manage` |
| newsletter (console) | `GET /admin/newsletter?status&pageNumber` (`data: {rows, counts}`) · `GET /admin/newsletter/export` (CSV sending list) | `marketing.manage` (+`customers.export` to export) |
| integrations | `/integrations` (owner only; secrets write-only) | owner |
| cart | `GET /cart` · `POST /cart/items {variantId, quantity}` · `PATCH/DELETE /cart/items/:variantId` | optional auth + `X-Cart-Token` |
| checkout | `POST /checkout/quote {thanaId, couponCode?}` · `POST /orders` (requires `Idempotency-Key`; COD only) | optional auth |
| orders (customer) | `GET /orders` · `GET /orders/:orderNumber` · `POST /orders/:orderNumber/cancel` (PENDING only) · `GET /orders/track?number&phone` or `?number&t` (signed link token; guest, throttled; answer includes `trackingToken`) | auth / public |
| orders (console) | `GET /admin/orders` (`status`, `searchTerm`, paging) · `GET /admin/orders/:id` (with `nextStatuses`) · `PATCH /admin/orders/:id/status {status, note}` | `orders.view` / `orders.manage` (+`orders.cancel` to cancel) |
| coupons | `GET/POST /admin/coupons` · `PUT /admin/coupons/:id` | `marketing.manage` |
| delivery | `GET/POST /admin/shipping-rates` · `PUT/DELETE /admin/shipping-rates/:id` | `shipping.manage` |
| inventory | `GET /admin/inventory?low=&q=` (SKU/name search, scarcest first, 300 max) · `GET /admin/inventory/:variantId/movements` · `POST /admin/inventory/:variantId/adjust {expected, delta, reason}` | `inventory.view` / `inventory.adjust` |
