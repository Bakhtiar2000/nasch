import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { AuditAction, type OrderStatus } from 'src/generated/prisma';
import { AnalyticsService } from 'src/main/analytics/analytics.service';
import { AuditService } from 'src/main/audit/audit.service';
import { SettingService } from 'src/main/setting/setting.service';
import { money } from 'src/utils/money';
import {
  INELIGIBLE_MESSAGE,
  SHOP_FAULT,
  customerEligibility,
  isPerishable,
  refundAmount,
} from './return-rules';
import {
  ApproveReturnDto,
  CompleteReturnDto,
  OpenReturnDto,
  ReceiveReturnDto,
  RejectReturnDto,
} from './returns.dto';
import { ReturnsRepository } from './returns.repository';

type Order = NonNullable<Awaited<ReturnType<ReturnsRepository['orderById']>>>;
type Staff = { id: string; permissions?: readonly string[] };

const bad = (m: string) => new HttpException(m, HttpStatus.BAD_REQUEST);
const notFound = (m = 'Not found') =>
  new HttpException(m, HttpStatus.NOT_FOUND);
const STAFF_FROM: readonly OrderStatus[] = [
  'SHIPPED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

@Injectable()
export class ReturnsService {
  constructor(
    private readonly repo: ReturnsRepository,
    private readonly settings: SettingService,
    private readonly audit: AuditService,
    private readonly analytics: AnalyticsService,
  ) {}

  /** Lines asked for must belong to the order and not exceed what is left to return. */
  private async checkLines(order: Order, items: OpenReturnDto['items']) {
    const already = await this.repo.returnedQuantities(order.id);
    const seen = new Set<string>();
    for (const i of items) {
      if (seen.has(i.orderItemId)) throw bad('Each item may be listed once');
      seen.add(i.orderItemId);
      const line = order.items.find((l) => l.id === i.orderItemId);
      if (!line) throw bad('That item is not in this order');
      if (i.quantity > line.quantity - (already.get(line.id) ?? 0))
        throw bad(
          `At most ${line.quantity - (already.get(line.id) ?? 0)} of ${line.productName} can be returned`,
        );
    }
  }

  private async perishable(order: Order, items: OpenReturnDto['items']) {
    const ids = order.items
      .filter((l) => items.some((i) => i.orderItemId === l.id))
      .map((l) => l.productId);
    const products = await this.repo.products(ids);
    return products.some(isPerishable);
  }

  async openByCustomer(
    orderNumber: string,
    userId: string,
    dto: OpenReturnDto,
  ) {
    const order = await this.repo.orderByNumber(orderNumber);
    if (!order || order.userId !== userId) throw notFound('Order not found');
    if (order.status !== 'DELIVERED')
      throw new HttpException(
        INELIGIBLE_MESSAGE.NOT_DELIVERED,
        HttpStatus.CONFLICT,
      );
    await this.checkLines(order, dto.items);
    const refusal = customerEligibility({
      reason: dto.reason,
      perishableLines: await this.perishable(order, dto.items),
      deliveredAt: await this.repo.deliveredAt(order.id),
      now: new Date(),
      windowDays: await this.settings.get<number>('returns.windowDays'),
    });
    if (refusal)
      throw new HttpException(
        INELIGIBLE_MESSAGE[refusal],
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    return this.repo.open({
      orderId: order.id,
      fromStatus: order.status,
      reason: dto.reason,
      note: dto.note ?? null,
      openedBy: userId,
      staff: false,
      items: dto.items,
    });
  }

  async openByStaff(orderId: string, dto: OpenReturnDto, user: Staff) {
    const order = await this.repo.orderById(orderId);
    if (!order) throw notFound('Order not found');
    if (!STAFF_FROM.includes(order.status))
      throw new HttpException(
        'A return can be opened once the order has been shipped',
        HttpStatus.CONFLICT,
      );
    if (dto.reason === 'DELIVERY_FAILED' && order.status === 'DELIVERED')
      throw bad('A delivered order did not fail delivery');
    await this.checkLines(order, dto.items);
    const r = await this.repo.open({
      orderId,
      fromStatus: order.status,
      reason: dto.reason,
      note: dto.note ?? null,
      openedBy: user.id,
      staff: true,
      items: dto.items,
    });
    await this.audit.record({
      entityType: 'Order',
      entityId: orderId,
      action: AuditAction.UPDATE,
      summary: `Order ${order.orderNumber}: return opened by staff (${dto.reason})`,
      oldValues: { status: order.status },
      newValues: { status: 'RETURN_REQUESTED' },
    });
    return r;
  }

  async mine(orderNumber: string, userId: string) {
    const order = await this.repo.orderByNumber(orderNumber);
    if (!order || order.userId !== userId) throw notFound('Order not found');
    return this.repo.forOrder(order.id);
  }

  list(status?: Parameters<ReturnsRepository['list']>[0]) {
    return this.repo.list(status);
  }

  private async load(id: string) {
    const r = await this.repo.byId(id);
    if (!r) throw notFound('Return not found');
    const order = (await this.repo.orderById(r.orderId))!;
    return { r, order };
  }

  /** The return with its order and what completing it would refund now. */
  async get(id: string) {
    const { r, order } = await this.load(id);
    return { ...r, order, refundDue: await this.refundDue(r, order) };
  }

  private async refundDue(
    r: Awaited<ReturnType<ReturnsRepository['byId']>> & object,
    order: Order,
  ) {
    const { paid, refunded } = await this.repo.money(order.id);
    return refundAmount({
      lines: r.items.map((i) => ({
        unitPrice: order.items.find((l) => l.id === i.orderItemId)!.unitPrice,
        quantity: i.quantity,
      })),
      orderSubtotal: order.subtotal,
      orderDiscount: order.discountTotal,
      deliveryFee: order.deliveryFee,
      includeDelivery: r.refundDelivery,
      paid,
      alreadyRefunded: refunded,
    });
  }

  async approve(id: string, dto: ApproveReturnDto) {
    const { r } = await this.load(id);
    if (dto.refundDelivery && !SHOP_FAULT.includes(r.reason))
      throw bad(
        'The delivery fee is refunded only when the item was damaged or wrong',
      );
    await this.repo.approve(id, dto.note ?? null, !!dto.refundDelivery);
    return this.get(id);
  }

  async reject(id: string, dto: RejectReturnDto, user: Staff) {
    const { r, order } = await this.load(id);
    if (r.reason === 'DELIVERY_FAILED')
      throw bad(
        'A failed delivery cannot be rejected; receive the parcel and complete the return',
      );
    await this.repo.reject(id, order.id, dto.note, user.id);
    return this.get(id);
  }

  async receive(id: string, dto: ReceiveReturnDto, user: Staff) {
    const { r, order } = await this.load(id);
    const perishable = new Set(
      (await this.repo.products(order.items.map((l) => l.productId)))
        .filter(isPerishable)
        .map((p) => p.id),
    );
    const lines = r.items.map((i) => {
      const line = order.items.find((l) => l.id === i.orderItemId)!;
      const asked =
        dto.items.find((d) => d.returnItemId === i.id)?.restock ?? false;
      // Food that left the shop is never put back on sale if it is perishable.
      return {
        returnItemId: i.id,
        variantId: line.variantId,
        quantity: i.quantity,
        restock: asked && !perishable.has(line.productId),
      };
    });
    await this.repo.receive(id, order.id, lines, user.id);
    return this.get(id);
  }

  async complete(id: string, dto: CompleteReturnDto, user: Staff) {
    const { r, order } = await this.load(id);
    if (r.status !== 'RECEIVED')
      throw new HttpException(
        'Receive the goods before completing the return',
        HttpStatus.CONFLICT,
      );
    const amount = await this.refundDue(r, order);
    const owed = amount.greaterThan(0);
    if (owed) {
      if (!user.permissions?.includes('payments.refund'))
        throw new HttpException(
          'Recording a refund needs the payments.refund permission',
          HttpStatus.FORBIDDEN,
        );
      if (!dto.method || !dto.reference)
        throw bad('Say how the money was refunded and give its reference');
      if (dto.method === 'GATEWAY')
        throw bad(
          'Gateway refunds are not available yet; refund by cash, bKash, Nagad or bank and record it',
        );
    }
    // Everything back (this return plus earlier completed ones) → RETURNED.
    const returned = await this.repo.returnedQuantities(order.id);
    const all = order.items.every(
      (l) => (returned.get(l.id) ?? 0) >= l.quantity,
    );
    const { paid, refunded } = await this.repo.money(order.id);
    const refundedAfter = refunded.plus(owed ? amount : money(0));
    const paymentStatus = paid.isZero()
      ? null
      : refundedAfter.greaterThanOrEqualTo(paid)
        ? 'REFUNDED'
        : refundedAfter.greaterThan(0)
          ? 'PARTIALLY_REFUNDED'
          : null;
    await this.repo.complete({
      id,
      orderId: order.id,
      orderTo: all ? 'RETURNED' : 'DELIVERED',
      refund: owed
        ? { amount, method: dto.method!, reference: dto.reference! }
        : null,
      paymentStatus,
      actorId: user.id,
    });
    await this.audit.record({
      entityType: 'Order',
      entityId: order.id,
      action: AuditAction.UPDATE,
      summary: `Order ${order.orderNumber}: return completed${owed ? `, refunded ${amount.toString()} ${order.currency} (${dto.method})` : ''}`,
      oldValues: {
        status: 'RETURN_REQUESTED',
        paymentStatus: order.paymentStatus,
      },
      newValues: {
        status: all ? 'RETURNED' : 'DELIVERED',
        paymentStatus: paymentStatus ?? order.paymentStatus,
      },
    });
    if (owed)
      await this.analytics.record('refund', {
        orderId: order.id,
        value: amount,
        currency: order.currency,
      });
    return this.get(id);
  }
}
