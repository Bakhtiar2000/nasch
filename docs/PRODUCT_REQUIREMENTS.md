# Product Requirements

Source: the owner's NASCH master prompt, condensed and prioritised. Architecture follows Xecom
(`PROJECT_CONTEXT.md`); *product* requirements below follow the prompt unless marked.

**Priority**: **P0** launch-blocking · **P1** launch-desirable (target within 4 weeks of launch) ·
**P2** post-launch · **P3** designed, deferred, feature-flagged until the business needs it.

## 1. Brand and market

- **NASCH** — from German *naschen* (to snack on sweets). Tagline "A Little Bite of Delight." Premium, warm,
  indulgent, contemporary. Hero line "Life is sweeter with a little NASCH."
- Categories: chocolates · bars & pralines · cookies & biscuits · cakes · pastries · traditional sweets · gift boxes & seasonal.
- Launch market Bangladesh: BDT ৳, Bengali default + English, BD phone validation, division/district/upazila addresses,
  COD + SSLCommerz + bKash + Nagad, local couriers. **Locale, currency, zones and gateways are configuration, not code.**
- Palette: cocoa `#39251F`, cream `#F4EBDD`, caramel `#B87950`, biscuit `#D8BDA4`, burgundy `#7A343D`, sage `#89917A`.
  Fonts: display serif (DM Serif Display / Cormorant), DM Sans body, Inter admin data, Noto Sans Bengali; self-hosted.

## 2. Surfaces

| Surface | Audience | Priority |
|---|---|---|
| Storefront (home, catalogue, PDP, search, cart, checkout, content) | public | P0 |
| Account (profile, addresses, orders, wishlist, reviews) | customers | P0 (orders, addresses) / P1 (rest) |
| Public order tracking (`/track`) | public, verified by order no. + phone | P0 |
| Admin console | staff by permission | P0 |
| Backend API | all | P0 |

## 3. Requirement areas

### R1 Catalogue (P0)
Categories (tree, translated); product types with typed attributes (chocolate: cocoa %, flavour; cake: serving size,
flavour; gift box: piece count); products with variants (50/80/100 g; 4/9/16 pcs), per-variant SKU, barcode,
price, compare-at, cost (admin only), weight, stock, low-stock threshold, images; ingredients, allergens,
nutrition, storage, shelf life, weight/dimensions; draft/active/archived; featured; SEO per locale; collections
(manual + seasonal); related products; recently viewed (client + account).
Filters via backend query params: category, price range, availability, product type, flavour, cocoa %, dietary,
occasion, rating; sorts: popularity, newest, price, rating. Pagination. Facets only for options in use.
Unpublished products never appear, are never indexed, and are refused at the basket.

### R2 Search (P0 basic, P1 analytics)
Autocomplete/suggestions, by name/category/SKU/flavour, Bengali and English, typo tolerance (trigram).
Track queries, zero-result queries, result clicks, search→purchase; admin report. Popular/recent searches.

### R3 Cart and pricing (P0)
Guest cart (token) and account cart; add/remove/update/change variant; merge on login (same variant+answers sums,
capped by stock/limits, with a visible note of any reduction); coupons; delivery estimate; subtotal, discount,
shipping, VAT-included, payable. Unavailable/unpublished/over-limit lines are flagged in the cart, never silently kept.
Backend reprices on every read and at checkout.

### R4 Checkout and order placement (P0)
Customer info (name, BD phone, optional email, guest allowed) → address (division/district/upazila/area/street/
landmark/postcode/label; saved addresses) → delivery method (standard, express, scheduled, pickup — each enabled
by setting) → summary → payment (COD, SSLCommerz, bKash, Nagad; each toggleable) → confirmation (order number,
summary, payment status, address, ETA, tracking link, support contact) + notification.
Atomic, idempotent placement (see `ORDER_LIFECYCLE.md` §6). Perishable rules: lead time, cut-off, delivery-day and
blackout restrictions, daily capacity. Customised items (message on cake, required date, slot, instructions) only where the product enables them.

### R5 Orders, fulfilment, tracking (P0)
Explicit state machine (`ORDER_LIFECYCLE.md`), immutable timeline, admin queues and filters (number, customer, phone,
date range, status, payment status, courier, zone, value), bulk actions with per-item validation, assignment, internal
notes vs customer notes, invoice + packing slip (PDF, Bengali-capable), CSV export, resend confirmation, cancel,
refund, replacement order. Public tracking: order no. + phone, rate-limited; shows status, payment, product summary,
timeline, courier + tracking no., ETA, support contact; **no details from an order number alone**.

### R6 Payments and finance (P0 COD + SSLCommerz; P1 bKash, Nagad)
Payment lifecycle separate from fulfilment; adapter per gateway (create session, verify, callback, IPN, status query,
refund, reconcile); server-side verification; idempotent updates; duplicate-callback protection; redacted gateway logs;
reconciliation view. Finance dashboard with *defined* metrics: gross sales (placed, ex-cancelled), net sales,
discounts, shipping revenue, refunds, COD outstanding (delivered, unpaid cash), online totals, failed
transactions, daily/monthly revenue (money received), AOV — each with a written definition in the UI.

### R7 Inventory (P0 core, P1 lots/suppliers)
Stock levels, low/out-of-stock, adjustments with reason, movement history for every change, damaged/expired, batches
with manufacture/expiry dates and FEFO for flagged products, suppliers, purchase records, stock take. Made-to-order
products use capacity instead of stock. Multi-location transfers: P3, flagged.

### R8 Delivery and couriers (P0 zones/rules; P1 courier APIs)
Zones by division/district/upazila with rates; weight bands; free-shipping threshold; express fee; same-day cut-off;
estimated windows; perishable handling. Courier abstraction: create/cancel shipment, fetch tracking, webhook (verified
by asking the API), scheduled fallback sync, secure credentials. Providers: Pathao, Steadfast first; RedX later.

### R9 Customers, auth, RBAC (P0)
Guest shopping; phone+password, email+password, OTP login; verification; password reset; refresh rotation; logout
everywhere; secure HttpOnly cookies + CSRF protection for cookie-authenticated mutations. Profile, addresses, history.
Staff: invitations (invitee sets own password), 10 role presets (configurable), granular permissions, deactivate,
login history, last activity, session revocation, optional TOTP 2FA, audit of sensitive actions.
Segments (new, returning, high-value, inactive, frequent, at-risk, abandoned cart, failed delivery) computed by rules; custom segments (P2).

### R10 CRM and marketing (P1)
Lead capture: newsletter, contact form, bulk/corporate/wedding/custom-cake inquiries, WhatsApp click-through,
abandoned carts, back-in-stock. Lead lifecycle NEW→CONTACTED→QUALIFIED→PROPOSAL_SENT→CONVERTED (+UNQUALIFIED, LOST,
FOLLOW_UP_REQUIRED), notes, follow-ups, assignment, create order from lead. Abandoned-cart recovery with configurable
sequence, suppression, consent checks, no indefinite reminders. Newsletter with double opt-in, unsubscribe, consent
timestamps/source, suppression list. WhatsApp via official API (P2/P3). Coupons, campaigns, landing pages (P1); loyalty (P3).

### R11 Reviews (P1)
Star + text + images; **verified-purchase badge only for real purchasers**; moderation queue (suspicious not auto-published);
report; admin response; helpful votes; sorting; original content never altered by moderation.

### R12 Content and SEO (P1)
Homepage sections reorderable/toggleable; hero/promo banners; brand story, about, contact, FAQ, policies, blog; draft/
published/scheduled/preview; bn+en; structured blocks, no page builder. SEO: SSR pages, metadata per locale, canonical,
sitemap, robots, product/breadcrumb/organization JSON-LD, OG, redirects, noindex for filtered/duplicate URLs and unpublished items.

### R13 Notifications (P0 order/payment email+SMS; P1 rest)
Central module; channels email, SMS, WhatsApp, in-app, admin bell; bn/en templates; retry/backoff/dead-letter; delivery
status; never blocks an order. Customer events: verification, reset, order confirmation, payment, processing, shipped,
out for delivery, delivered, cancellation, refund, back in stock, review request, promotions (consent). Admin events: new
order, failed payment, high-value order, low/out of stock, courier failure, queue failure, new bulk inquiry.

### R14 Analytics and reports (P1)
First-party event table (names in prompt §19.1), UTM + first/last-touch attribution preserved to the order, funnel
(visitors → product views → add to cart → checkout → order placed → paid → delivered) with date/source/campaign filters.
GA4/GTM/Meta Pixel/CAPI behind consent, no PII. Admin overview (today…custom range) and reports (sales, inventory,
customer, operational) with CSV/XLSX; PDF where sensible; exports obey permissions. Charts only from real data, with empty states.

### R15 Traffic and abuse (P1 limits/bot, P3 waiting room)
Redis-backed (when configured) rate limits per sensitive endpoint, 429 + `Retry-After`; Turnstile on abuse-prone forms;
OTP throttling; suspicious-checkout and duplicate-order detection; coupon abuse limits; review spam checks; crawler-friendly.
Waiting room: designed, off by default, built only if load tests show the need.

### R16 Non-functional (P0)
Mobile-first, fast on mobile networks; Lighthouse targets (perf 90+, a11y 95+, BP 95+, SEO 95+) **measured, not claimed**;
WCAG AA contrast; no unnecessary hydration; no stale availability at checkout; accessible modals/menus; bn text renders in
UI, PDFs and invoices; structured logs; `/health` and `/health/ready`; backups with a tested restore.

## 4. Roles (presets; configurable rows)

Super Admin (platform owner, all) · Owner · Operations Manager · Order Manager · Inventory Manager · Marketing Manager ·
Customer Support · Finance Manager · Content Manager · Delivery Manager. Permissions are `resource.action`
(e.g. `orders.read`, `orders.update_status`, `orders.cancel`, `payments.refund`, `inventory.adjust`, `products.costs`,
`customers.export`, `reports.read`, `staff.manage`, `settings.manage`). Owner is never restricted; credentials, ownership
transfer are not permissions.

## 5. Out of scope for the first release

Multi-location stock transfers, loyalty/referrals, virtual waiting room, WhatsApp broadcasts, custom segment builder UI,
XLSX/PDF for every report, Meta CAPI, address autocomplete, multi-currency checkout. Each is designed (docs/DB room left)
and tracked as P2/P3 — not stubbed in the UI.

## 6. Definition of done (from the prompt, restated)

A feature is **Verified** only when its customer/admin/financial/CRM/marketing/operational/security workflow runs end to
end against a real database (and a gateway sandbox for payments), with tests for the rules it enforces. See
`PROGRESS_TRACKER.md` for per-feature acceptance criteria.
