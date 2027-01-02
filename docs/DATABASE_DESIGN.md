# Database Design

PostgreSQL on Neon, Prisma 7 (`prisma-client-js`, pg adapter). Multi-file schema under
`nasch-backend/prisma/models/`. This is the **design**; the schema files are the authority once written.

## 1. Conventions

- IDs: `String @id @default(uuid())` (UUID v4 — non-guessable). Human references (`NS-240001`) are a separate unique `orderNumber` from a DB sequence + check digit; never the PK.
- Money: `Decimal(12,2)` in BDT with an explicit `currency String @default("BDT")` on every money-bearing header row (order, payment, refund, coupon, price). Cost price omitted globally (`GLOBAL_OMIT`). Never floats.
- Time: `DateTime` UTC (`timestamptz`); localised in the presentation layer; "business day" = Dhaka date computed in `dhakaDate()`. Date-only business fields (expiry, delivery date, blackout) use `@db.Date` holding the Dhaka calendar date.
- Enums for closed state machines (`OrderStatus`, `PaymentStatus`…); **open sets are rows** (roles, permissions, attributes, product types, zones, couriers).
- Translations: `*_translations` rows `(entityId, locale)` unique, fields = translatable text + SEO. Base row holds language-neutral data and a slug per locale lives on the translation (`@@unique([locale, slug])`).
- Uniques on SKU, slugs, `orderNumber`, `(provider, providerTransactionId)`, `idempotencyKey`, `(customerId, productId)` for reviews/wishlist — **service and constraint both**.
- Soft delete only where there is a business reason: `isActive/archivedAt` on products, categories, addresses, variants-with-history; **never** delete orders, payments, refunds, stock movements, audit. FK actions explicit: catalogue → order items `Restrict`; child rows owned by a parent `Cascade`; optional links `SetNull`.
- Immutability by trigger: `audit_logs`, `order_events`, `stock_movements`, `payment_transactions`, `refunds` (amount), `notification_deliveries` rows once SENT refuse DELETE/amount UPDATE (`SET LOCAL nasch.financial_override`/`nasch.audit_purge` for the retention sweep only).
- Indexes come from the repository's actual filter/sort, not intuition; every FK that is joined on gets one; composite pairs (`products(status, createdAt)`, `payments(status, updatedAt)`, `orders(status, createdAt)`, `order_events(orderId, createdAt)`, `stock_movements(variantId, createdAt)`). Search: GIN on `tsvector` and `gin_trgm_ops` over translated names/SKU.
- Extensions: `pg_trgm`, `unaccent` (not for Bengali), `citext` for email/phone-normalised keys.
- Phone numbers stored normalised E.164 (`+8801XXXXXXXXX`), validated by one `bd-phone.ts` (11-digit local, operators 013–019), display formatting separate.

## 2. Model inventory by file

| File | Models |
|---|---|
| `enums.prisma` | `Role` base (CUSTOMER, STAFF, OWNER), `OrderStatus`, `PaymentStatus`, `PaymentMethod`, `RefundStatus`, `ReturnStatus`, `ShipmentState`, `LeadStatus`, `NotificationChannel/Status`, `ReviewStatus`, `ContentStatus`, `Locale`, `StockMovementType`, `FulfilmentMode`, `AttributeDataType`, `ProductBadge` (D-73) |
| `user.prisma` | `User` (customer and staff in one table; `role` CUSTOMER/STAFF/OWNER; TOTP fields on the row), `TeamRole` (`permissions String[]`), `StaffInvite`, `RefreshSession`, `LoginHistory`, `OtpChallenge`, `Address` |
| `location.prisma` | `Country`, `Division`, `District`, `Thana` (upazila), `Area` (optional neighbourhoods for delivery) |
| `catalogue.prisma` | `Category`, `CategoryTranslation`, `ProductType`, `Attribute`, `AttributeOption`, `ProductTypeAttribute`, `Product` (`badges ProductBadge[]`, default empty, D-73), `ProductTranslation`, `ProductVariant`, `VariantOption`, `ProductImage`, `ProductVideo`, `ProductAttributeValue`, `Collection`, `CollectionTranslation`, `CollectionProduct`, `ProductRelation`, `Brand` |
| `commerce.prisma` | `Cart`, `CartItem`, `Coupon`, `CouponProduct`, `CouponCategory`, `CouponUsage`, `Campaign`, `CampaignProduct`, `OrderQueue` (D-59: name, folded `nameKey` unique and checked against the name, normalised `filters` object; counts are computed, never stored), `Order` (indexes `(paymentStatus, placedAt)` and `(placedAt)` for the console filters; with the hold flag `holdReason`/`heldAt`/`heldById`, all or none by check, D-57), `OrderItem`, `OrderEvent`, `OrderNote`, `CustomField`/`OrderItemField` (message on cake etc.) |
| `inventory.prisma` | `StockMovement`, `InventoryBatch`, `BatchAllocation`, `Supplier`, `PurchaseRecord`, `PurchaseItem`, `StockTake`, `StockTakeLine` |
| `production.prisma` | `ProductionCapacityRule`, `ProductionCapacityUse`, `BlackoutDate`, `DeliverySlot` |
| `payment.prisma` | `Payment`, `PaymentTransaction`, `PaymentWebhookEvent`, `Refund`, `ReturnRequest`, `ReturnItem`, `ReturnEvidence`, `PaymentReconciliation`, `CourierSettlement` |
| `delivery.prisma` | `ShippingMethod`, `ShippingZoneRate`, `ShippingWeightBand`, `ShipmentEvent`, `Courier` (config row; credentials in `Integration`) |
| `crm.prisma` | `Lead`, `LeadActivity`, `Inquiry`, `NewsletterSubscriber`, `MarketingConsent`, `AbandonedCart`, `CustomerTag`, `CustomerTagAssignment` (segments are computed, not stored — D-46), `BackInStockRequest`, `Review`, `ReviewMedia`, `ReviewVote`, `ReviewReport`, `Wishlist`, `WishlistItem` |
| `content.prisma` | built (M-45, D-51): `ContentPage` (pages and posts; bn/en inline; blocks as JSON arrays of typed plain-text blocks; DRAFT/PUBLISHED + `publishAt`), `Banner` (HERO/PROMO/PAGE, window; `pageKey` for PAGE banners only, D-74), `Popup` (D-75: the welcome pop-up; title, `body` RichDoc JSON, picture + alt, button, coupon code, `pages` HOME/ALL, `trigger` DELAY/SCROLL/EXIT + `triggerValue`, `frequency` ONCE/SESSION/DAILY, active + window, `priority`; index `(isActive, priority)`), `HomeSection` (D-81: `id`, `type` from `HOME_SECTION_TYPES`, `sortOrder`, on/off, `settings` JSON checked against the type's fields; a type may repeat except the hero; index `sortOrder`; migration `20261228090000_home_section_types` turned the old keys into rows and the old featured/best-seller keys into product shelves), `Redirect`. FAQ is a block type, not a table; `MenuItem` (D-58: HEADER/FOOTER, bn/en label, href, position unique per menu; checks for non-blank labels, position 0–19, href starting `/` or `https://`). Categories still lead the header; menus add links after them |
| `analytics.prisma` | built (M-42, R-14, D-114): `AnalyticsVisitor` (who a browser belongs to: `userId` or a guest's `orderId`, exactly one by check, cascade-deleted with either; latest link wins), `AnalyticsEvent` (raw, append-only by trigger, 13 months; `scroll` / `user_engagement` with `scrollPercent` ∈ {25,50,75,90} and `engagedSeconds` 1–1800 by check; D-117: `coco_shown` / `coco_clicked` / `coco_hushed` (Coco's greetings, the kind in `listName`); index `(visitorKey, occurredAt)`; `carts.visitorKey` on guest baskets) and `AnalyticsDaily` (one row per Dhaka day × event × source/medium/campaign, written only by the retention sweep; '' means no source; visitors/sessions are distinct within the day only, so a range sum overcounts returning visitors — reports therefore count visitors from raw events only, D-53) |
| `system.prisma` | `Notification`, `NotificationDelivery`, `NotificationTemplate`, `AuditLog`, `AnalyticsEvent`, `SearchQuery`, `Integration`, `Setting`, `StoreSettings`, `BackgroundJobRecord`, `SchedulerClaim` |

Deliberate departures from the prompt's list: no `UserRole` (one `TeamRole` per staff member, Xecom style — multi-role is a later need);
no `OrderAddressSnapshot` (addresses are immutable once used); no `StockReservation`/`InventoryLocation`
(D-08; location stock is a flagged later extension); `Session` is `RefreshSession`; `PromotionProduct` is `CampaignProduct`.

## 3. ER diagrams

### 3.1 Identity and addresses

```mermaid
erDiagram
  User }o--o| TeamRole : "holds (staff)"
  User ||--o{ RefreshSession : "sessions"
  User ||--o{ LoginHistory : logs
  User ||--o{ OtpChallenge : "otp"
  User ||--o{ Address : "saves"
  Address }o--|| Thana : "in"
  Thana }o--|| District : in
  District }o--|| Division : in
  Division }o--|| Country : in
```

`User(id, phone?, email?, passwordHash?, role, isGuest, status, locale, emailVerifiedAt, phoneVerifiedAt)` — unique
on normalised phone and on email (partial: non-guest). `Address` carries `label, recipientName, phone, thanaId,
area, line1, landmark, postalCode, archivedAt` and is archived, not edited, once an order referenced it.

### 3.2 Catalogue

```mermaid
erDiagram
  Category ||--o{ Category : parent
  Category ||--o{ CategoryTranslation : i18n
  ProductType ||--o{ ProductTypeAttribute : defines
  Attribute ||--o{ ProductTypeAttribute : used
  Attribute ||--o{ AttributeOption : options
  Category ||--o{ Product : "primary"
  ProductType ||--o{ Product : "shape"
  Product ||--o{ ProductTranslation : i18n
  Product ||--o{ ProductVariant : "sold as"
  ProductVariant ||--o{ VariantOption : "axes"
  AttributeOption ||--o{ VariantOption : value
  Product ||--o{ ProductImage : media
  ProductVariant ||--o{ ProductImage : "variant images"
  Product ||--o{ ProductAttributeValue : typed
  Attribute ||--o{ ProductAttributeValue : of
  Collection ||--o{ CollectionProduct : groups
  Product ||--o{ CollectionProduct : in
  Product ||--o{ ProductRelation : "related"
```

`Product` — `fulfilmentMode (STOCKED | MADE_TO_ORDER)`, `trackBatches`, `leadTimeHours`, `cutoffTime`,
`minOrderQty/maxOrderQty`, `isCustomizable` (+ `allowedFields`), `returnPolicyId/returnable`, `isPerishable`,
`shelfLifeDays`, `storageInstructions` (translated), `allergens` (typed attribute, multi-value), `status
(DRAFT|ACTIVE|ARCHIVED)`, `isFeatured`, `publishedAt`, listing sort keys (D-60: `sortNameBn`/`sortNameEn` kept by a trigger on translations, with ICU collations `bn-x-icu` / `en-x-icu` set by hand (D-65; Prisma does not see them), `minPrice` and `sortPrice` by a trigger on variants, `sortPrice` corrected for running campaigns by `PricingService`; each indexed with `status`), SEO on the translation. `ProductVariant` — `sku` unique,
`barcode?`, `price`, `compareAtPrice?`, `cost` (omitted), `weightGrams`, `stockQuantity`, `lowStockThreshold`,
`isDefault` (exactly one per product, deferred trigger), `status`. Stock lives on the **variant**; made-to-order
variants have `stockQuantity = NULL` (capacity applies instead).

### 3.3 Commerce

```mermaid
erDiagram
  User ||--o{ Cart : owns
  Cart ||--o{ CartItem : lines
  CartItem }o--|| ProductVariant : of
  User ||--o{ Order : places
  Order ||--o{ OrderItem : lines
  OrderItem }o--|| ProductVariant : "snapshot of"
  Order ||--o{ OrderEvent : timeline
  Order ||--o{ OrderNote : notes
  Order }o--|| Address : "ships to"
  Order }o--o| ShippingMethod : via
  Order }o--o| Coupon : used
  Coupon ||--o{ CouponUsage : uses
  CouponUsage }o--|| Order : on
  Campaign ||--o{ CampaignProduct : discounts
  Order ||--|| Payment : "paid by"
  Payment ||--o{ PaymentTransaction : attempts
  Payment ||--o{ Refund : refunds
  Order ||--o{ ReturnRequest : returns
  ReturnRequest ||--o{ ReturnItem : lines
  ReturnRequest ||--o| Refund : "settles"
```

`Order` — `orderNumber`, `idempotencyKey` (unique), `status`, `hold*`, `customerId`, `guestEmail/guestPhone`,
`addressId`, `shippingMethodId`, `deliveryDate`, `deliverySlotId?`, money: `subtotal, discountTotal,
shippingFee, taxAmount, taxRate, total, currency`, `couponCode` (snapshot), attribution (`utmSource…`, `firstTouch`,
`lastTouch`), `carrier/trackingNumber/shippedAt/deliveredAt`, `placedAt`. `OrderItem` snapshots `name (per locale),
sku, optionsLabel, unitPrice, compareAtPrice, quantity, lineTotal, taxIncluded, fulfilmentMode, imageUrl`, plus the
customer's answers to custom fields (message on cake) copied as `OrderItemField` rows.

### 3.4 Inventory, production, fulfilment

```mermaid
erDiagram
  ProductVariant ||--o{ StockMovement : history
  ProductVariant ||--o{ InventoryBatch : lots
  InventoryBatch ||--o{ BatchAllocation : "allocated to"
  OrderItem ||--o{ BatchAllocation : takes
  Supplier ||--o{ PurchaseRecord : supplies
  PurchaseRecord ||--o{ PurchaseItem : lines
  PurchaseItem }o--|| ProductVariant : restocks
  ProductionCapacityRule ||--o{ ProductionCapacityUse : "used per date"
  Product }o--o{ ProductionCapacityRule : "capped by"
  Order ||--o{ ShipmentEvent : journey
  ShippingMethod ||--o{ ShippingZoneRate : "priced by zone"
  ShippingMethod ||--o{ ShippingWeightBand : "weight bands"
```

### 3.5 CRM, marketing, content, platform

```mermaid
erDiagram
  Lead ||--o{ LeadActivity : history
  Lead }o--o| User : "assigned to"
  Lead }o--o| Order : "converted to"
  User ||--o{ MarketingConsent : "consents"
  NewsletterSubscriber ||--o{ MarketingConsent : "consents"
  Cart ||--o| AbandonedCart : "recovery"
  User ||--o{ CustomerTagAssignment : tagged
  CustomerTag ||--o{ CustomerTagAssignment : applied
  Product ||--o{ Review : reviewed
  User ||--o{ Review : writes
  Review ||--o{ ReviewMedia : images
  Page ||--o{ PageTranslation : i18n
  Page ||--o{ ContentBlock : blocks
  User ||--o{ Notification : receives
  Notification ||--o{ NotificationDelivery : "per channel"
  User ||--o{ AuditLog : "acts"
```

## 4. Important relationships explained

- **Product → Variant → Option axes.** A product has one or more variants; each variant picks exactly one
  `AttributeOption` per axis the product type declares as a variant axis (Size, Pieces). The service
  (`assertVariantAttributes`) enforces one option per axis; the DB enforces `(variantId, attributeId)` unique.
  Descriptive attributes (cocoa %, flavour, dietary tags, allergens) are `ProductAttributeValue` rows used by filters.
- **Order → Items are snapshots.** Orders never read the live variant for names, prices or options after placement;
  catalogue rows referenced by order items cannot be hard-deleted (`Restrict`) — products are archived.
- **Order ↔ Payment is 1:1; attempts are many.** `Payment` holds the money state and aggregate; `PaymentTransaction`
  is one gateway interaction (init, callback, IPN, validation, query). `PaymentWebhookEvent` stores the raw
  (redacted) delivery, deduped by `(provider, eventId)`, so a duplicate callback is a no-op.
- **Stock figure vs lots vs movements.** `ProductVariant.stockQuantity` is the only number checkout compares.
  `StockMovement` explains every change (PURCHASE, SALE, CANCELLATION, RETURN, DAMAGE, EXPIRY, ADJUSTMENT,
  CORRECTION, STOCK_TAKE). `InventoryBatch` (manufactured, expiry, batch no., remaining) breaks the figure down for
  FEFO and expiry alerts. A trigger/test asserts `Σ batch.remaining ≤ stockQuantity` for tracked variants.
- **Capacity.** `ProductionCapacityRule(scope: PRODUCT|PRODUCT_TYPE|CATEGORY, dailyMax, leadTimeHours, cutoffTime)`
  with `ProductionCapacityUse(ruleId, date, used)` claimed by conditional update at placement and released on cancel.
  `BlackoutDate(date, scope, reason)` and `DeliverySlot(label, from, to, maxOrders)`.
- **Consent is independent of accounts.** `MarketingConsent(subjectType, subjectId|email|phone, channel, status,
  source, ipHash, grantedAt, withdrawnAt)` is append-only (a withdrawal is a new row). A suppression list is the
  latest-row-wins view. Promotional sends check it.
- **Audit and analytics are append-only** and keyed by actor/session, not FK-cascaded, so deleting a user never
  deletes the history (erasure replaces PII with a tombstone instead).

## 5. Seed and reference data

- `db:seed` (production-safe, idempotent upserts): Bangladesh + 8 divisions + 64 districts + 494 upazilas
  (`reference-data.ts`, test-pinned), permission catalogue + role presets, standard shipping methods,
  base settings, notification templates (bn/en), one owner (credentials from env, refused if exists).
  Refuses a database that has orders unless `--force`.
- `seed:dev` (guarded to localhost/dev): realistic NASCH catalogue (≈40 products, variants, images from a
  placeholder bucket), coupons, a few staff, orders in each status. **Never run against Neon prod.**

## 6. Migration policy

Migration name per change; dry-run on a Neon branch (or local Docker); no migration contains its own
`BEGIN/COMMIT`; destructive changes (drop column/table) use expand → backfill → contract across releases;
`prisma migrate deploy` in the release job with `DIRECT_URL`; drift check after.
