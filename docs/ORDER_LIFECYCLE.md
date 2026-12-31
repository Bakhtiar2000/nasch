# Order Lifecycle

Authority in code: `nasch-backend/src/main/order/order-status.ts` (the map below is its spec).
Fulfilment status, payment status, shipment status and return/refund status are **separate** state
machines that reference each other but never overwrite each other.

## 1. Order status (fulfilment)

```mermaid
stateDiagram-v2
  [*] --> PENDING: placed
  PENDING --> CONFIRMED: staff confirms (COD) / payment PAID (online, auto)
  PENDING --> REJECTED: staff declines (fraud, capacity, unreachable)
  PENDING --> CANCELLED: customer or staff cancels / unpaid expiry
  CONFIRMED --> PROCESSING
  CONFIRMED --> CANCELLED
  PROCESSING --> PREPARING: has made-to-order lines
  PROCESSING --> READY_TO_SHIP: stocked lines only
  PREPARING --> READY_TO_SHIP
  PROCESSING --> CANCELLED
  PREPARING --> CANCELLED: staff only, with reason
  READY_TO_SHIP --> SHIPPED: shipment booked / handed to courier
  READY_TO_SHIP --> DELIVERED: pickup orders only
  READY_TO_SHIP --> CANCELLED: staff only
  SHIPPED --> OUT_FOR_DELIVERY: courier word (API-verified)
  SHIPPED --> DELIVERED
  OUT_FOR_DELIVERY --> DELIVERED
  SHIPPED --> RETURN_REQUESTED: delivery failed / refused → return flow
  OUT_FOR_DELIVERY --> RETURN_REQUESTED
  DELIVERED --> RETURN_REQUESTED: return flow only
  RETURN_REQUESTED --> RETURNED: completed return only
  RETURN_REQUESTED --> DELIVERED: return rejected
  CANCELLED --> [*]
  REJECTED --> [*]
  RETURNED --> [*]
```

| Status | Meaning | Stock | Notes |
|---|---|---|---|
| PENDING | Placed, not accepted. Online: awaiting payment. | claimed | Unpaid online orders expire (default 120 min, configurable) → CANCELLED + restock. COD never expires. |
| CONFIRMED | Accepted by staff or auto after PAID | claimed | Customer notified. Made-to-order capacity is consumed at *placement*, not here. |
| PROCESSING | Being made up (pick/QC/packing queue) | claimed | |
| PREPARING | Production (baking/crafting) of made-to-order lines | claimed | Skipped for stocked-only orders. Mixed orders pass through it. |
| READY_TO_SHIP | Packed, awaiting courier/pickup | claimed | Shipment can be booked. Packing slip printable. |
| SHIPPED | Handed to courier (booking exists, `shippedAt` set) | claimed | Tracking number visible. |
| OUT_FOR_DELIVERY | Courier says out for delivery | claimed | |
| DELIVERED | Customer has it | sold | Needs a courier "delivered" (API-verified) **or** staff action with `orders.override` + reason (audited). Pickup orders: staff hands over. COD payment is *not* PAID by this — courier settlement or cash record does that. |
| CANCELLED | Cancelled before dispatch | restocked | Always through `cancelOrderAdmin`/customer cancel (stock, coupon, sales count, payment). Never set by a plain status update. |
| REJECTED | Declined by the shop before confirm | restocked | Customer notified with reason. |
| RETURN_REQUESTED | A return is open | unchanged | Set by the return module only. |
| RETURNED | Return completed (goods received, money refunded or none owed, every item back) | restocked per line policy | **Never settable by hand** — the map has no arrow a human can take. Perishable lines are not restocked (written off). |

**Hold** is a flag (`holdReason`, `heldAt`, `heldById` on `orders`, all three or none by a check constraint), not a
status (D-57). It can be placed from PENDING to READY_TO_SHIP; a held order can be confirmed, cancelled or
rejected but not made up or sent (`canMove` in `order-status.ts`; the status update compare-and-sets on
`heldAt IS NULL` for those moves). Cancelling or rejecting ends the hold in the same update. `HOLD_PLACED` /
`HOLD_RELEASED` events record who and why; neither the reason nor those events appear in any customer view.
Used for address verification, suspected fake orders, awaiting customer reply on a custom cake. The system places
one itself (D-61) when a new order repeats one the same phone placed within `order.duplicateWindowMinutes`
(default 30; 0 = off): same delivery address (case, spacing and punctuation ignored) and same basket. The order is
placed as normal; the hold (`heldById` "system", a `SYSTEM` event) names the earlier order for staff to compare.
It also places one (D-91) on a cash-on-delivery order whose risk score reaches `order.riskHoldScore` (default 50;
0 = record the score only); the note names the top reasons. An order already held as a duplicate keeps that hold.
Staff may enter an order taken by phone or chat (`POST /admin/orders`, D-97): the same placement, without the bot check, texted code, blocklist or risk hold; its source is the channel.
Before that, at or above `order.phoneCheckScore` (default 0 = off) a cash order is not placed at all until the customer types the code texted to its phone (428 → code sent, nothing claimed; D-96).

Rules enforced by the transition service (`OrderStatusService.change`):

1. Compare-and-set: `UPDATE … WHERE id = ? AND status = <read status>`; 0 rows ⇒ 409.
2. Permission per target (`orders.confirm`, `orders.process`, `orders.cancel`, `orders.override`…).
3. Required information per target (cancel/reject need a reason; SHIPPED needs a courier + consignment or a manual tracking number; DELIVERED by staff needs reason).
4. Business rules: perishable orders cannot go READY_TO_SHIP before their `requiredDeliveryDate − leadTime` unless override; a held order cannot pass CONFIRMED.
5. One `OrderEvent` row written in the same transaction (immutable — trigger refuses UPDATE/DELETE).
6. Notifications queued through `notify` with a key `order:{id}:status:{status}` so a repeat sends nothing twice.

Bulk actions are each item's own change (partial success reported per order), never one UPDATE.

## 2. Payment status

`UNPAID` (COD before collection) · `PENDING` (gateway session open) · `AUTHORIZED` (gateway-held, if the
provider supports it) · `PAID` · `FAILED` · `CANCELLED` · `PARTIALLY_REFUNDED` · `REFUNDED`.

- Online order: `PENDING → PAID` (validated server-to-server) | `FAILED` (retry allowed while the order is PENDING; new `PaymentTransaction` row per attempt) | `CANCELLED`.
- COD: `UNPAID → PAID` only when cash is collected: courier settlement (`recordCourierSettlement`, order by order) or a staff cash record with a reference. Delivered ≠ paid.
- `PARTIALLY_REFUNDED/REFUNDED` derive from completed `Refund` rows (sum vs amount paid). A `Refund` is **PENDING** until the gateway says so (asynchronous in SSLCommerz); a manual cash refund is recorded with reference + actor and requires `payments.refund`.
- Revenue = Σ `Payment.amount` where `PAID`, less completed refunds by `completedAt`. Cancelled/rejected orders excluded.

## 3. Shipment / courier status

`shipment_events` record the parcel's journey (booked, picked up, in transit, out for delivery, delivered,
failed attempt, returning, returned). Only a courier word verified by calling the courier's API, mapped by
`courier-status.ts`, may move an order — and only to OUT_FOR_DELIVERY or DELIVERED. Unknown words mean nothing.
A webhook identifies the consignment and is then verified by a status query; signature/secret checked where the
courier supports it; a scheduled sync is the fallback.

## 4. Return / refund status

`ReturnRequest`: `REQUESTED → APPROVED | REJECTED → PICKUP_SCHEDULED → RECEIVED → INSPECTED → REFUND_PENDING → COMPLETED` (or `REPLACEMENT_CREATED`).
Return eligibility is a **policy per product type / category** (cakes and fresh pastries: not returnable unless
damaged/wrong; sealed packaged goods: configurable window), evaluated by `return-rules.ts`. Evidence images go
to the private bucket. Refund amount is computed server-side: price paid for the returned lines less their
share of any coupon, never delivery fee unless the shop's fault, never more than paid less earlier refunds.
Completing a return is the only path into RETURNED / REFUNDED display states.

## 5. Order timeline

`order_events` (append-only): `type, fromStatus, toStatus, actorType (CUSTOMER|STAFF|SYSTEM|COURIER|GATEWAY), actorId, note, metadata, createdAt`.
Types include: ORDER_PLACED, PAYMENT_INITIATED, PAYMENT_CONFIRMED, PAYMENT_FAILED, ORDER_CONFIRMED, HOLD_PLACED,
HOLD_RELEASED, PREPARATION_STARTED, PACKAGE_PREPARED, HANDED_TO_COURIER, OUT_FOR_DELIVERY, DELIVERED,
CANCELLED, REJECTED, RETURN_REQUESTED, REFUND_COMPLETED, NOTE_ADDED (internal notes are *not* shown to customers).
The customer-facing tracking timeline is a filtered projection (customer-safe `type`s only); staff see all.

## 6. Placement guarantees (checklist for module 20)

1. Idempotency-Key unique → replay returns the same order.
2. Double click / concurrent submit: second request loses on the key or on the stock claim; never two orders.
3. Price manipulation: client sends variant ids + quantities + choices only; the server prices.
4. Overselling: conditional claim per variant; FEFO lot trim in the same transaction.
5. Capacity: made-to-order daily capacity claimed with the same conditional-update pattern per (rule, date).
6. Coupon: validated and its usage row claimed in the transaction (`usedCount < limit` conditional update; per-customer limit counts earlier redemptions by the same account, phone, delivery address or browser, D-94).
7. Delivery availability: thana deliverable + method offered + cut-off/slot valid, resolved before any write.
8. Online payment methods disabled in settings are refused server-side.
9. Notification/email failure never rolls back or delays the order.
