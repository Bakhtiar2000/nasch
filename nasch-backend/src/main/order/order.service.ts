import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { Prisma, AuditAction, type Locale } from 'src/generated/prisma';
import { CartService, type PricedLine } from 'src/main/cart/cart.service';
import { CouponService } from 'src/main/coupon/coupon.service';
import { NotificationService } from 'src/main/notification/notification.service';
import { templateForStatus } from 'src/main/notification/notification-templates';
import { AuditService } from 'src/main/audit/audit.service';
import { SettingService } from 'src/main/setting/setting.service';
import { ShippingService } from 'src/main/shipping/shipping.service';
import { ZERO, add, subtract, sum, type Money } from 'src/utils/money';
import {
  CancelOrderDto,
  CheckoutDto,
  ChangeStatusDto,
  ONLINE_METHODS_NOT_YET,
  OrderListQueryDto,
  QuoteDto,
  RecordCashDto,
} from './order.dto';
import type { AddressFields } from 'src/main/user/address-book';
import { OrderRepository } from './order.repository';
import {
  ORDER_TRANSITIONS,
  RESTOCKS,
  RETURN_FLOW_ONLY,
  canTransition,
  customerCanCancel,
} from './order-status';
import type { OrderStatus } from 'src/generated/prisma';

const CURRENCY = 'BDT';
const conflict = (m: string) => new HttpException(m, HttpStatus.CONFLICT);

interface Actor {
  userId?: string;
  cartToken?: string;
  locale: Locale;
}

@Injectable()
export class OrderService {
  constructor(
    private readonly repo: OrderRepository,
    private readonly cart: CartService,
    private readonly coupons: CouponService,
    private readonly shipping: ShippingService,
    private readonly settings: SettingService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
  ) {}

  /** The basket as it stands, ready to charge; refuses one that has changed under the shopper. */
  private async basket(actor: Actor) {
    const { cart, items } = await this.cart.currentItems(
      actor.userId,
      actor.cartToken,
    );
    const lines = this.cart.priceLines(items, actor.locale);
    if (!lines.length)
      throw new HttpException('Your basket is empty', HttpStatus.BAD_REQUEST);
    return { cart, lines };
  }

  private totals(lines: PricedLine[]) {
    return {
      subtotal: sum(lines.map((l) => l.lineTotal)),
      weight: lines.reduce((w, l) => w + l.weightGrams * l.quantity, 0),
    };
  }

  /** What the checkout page shows. The charge is computed by the same code. */
  async quote(dto: QuoteDto, actor: Actor) {
    const { lines } = await this.basket(actor);
    const { subtotal, weight } = this.totals(lines);
    let discount: Money = ZERO;
    let freeDelivery = false;
    let coupon: {
      applied: boolean;
      code: string;
      message: string | null;
    } | null = null;
    if (dto.couponCode) {
      try {
        const r = await this.coupons.evaluate(
          dto.couponCode,
          subtotal,
          this.who(actor.userId, null),
        );
        discount = r.discount;
        freeDelivery = r.freeDelivery;
        coupon = { applied: true, code: r.code, message: null };
      } catch (e) {
        coupon = {
          applied: false,
          code: dto.couponCode.toUpperCase(),
          message:
            e instanceof HttpException
              ? e.message
              : 'Coupon could not be applied',
        };
      }
    }
    const ship = await this.shipping.quote(
      dto.thanaId,
      subtotal,
      weight,
      freeDelivery,
    );
    return {
      currency: CURRENCY,
      lines,
      subtotal,
      discountTotal: discount,
      deliveryFee: ship.fee,
      total: add(subtract(subtotal, discount), ship.fee),
      coupon,
      canCheckout: lines.every((l) => l.problem === null),
    };
  }

  private who(userId: string | undefined, phone: string | null) {
    return {
      userId,
      guestKey:
        !userId && phone
          ? createHash('sha256').update(phone).digest('hex').slice(0, 32)
          : undefined,
    };
  }

  async place(dto: CheckoutDto, key: string, actor: Actor) {
    // A retry (double click, dropped connection) returns the order already made.
    const replay = await this.repo.byKey(key);
    if (replay) return { order: replay, replayed: true };

    if (
      !actor.userId &&
      !(await this.settings.get<boolean>('checkout.guestCheckout'))
    )
      throw new HttpException(
        'Please sign in to place an order',
        HttpStatus.FORBIDDEN,
      );
    if (
      !dto.customerEmail &&
      (await this.settings.get<boolean>('checkout.emailRequired'))
    )
      throw new HttpException(
        'An email address is required',
        HttpStatus.BAD_REQUEST,
      );
    if (
      (ONLINE_METHODS_NOT_YET as readonly string[]).includes(dto.paymentMethod)
    )
      throw new HttpException(
        'This payment method is not available yet',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );

    const { cart, lines } = await this.basket(actor);
    const bad = lines.find((l) => l.problem !== null);
    if (bad)
      throw conflict(
        `${bad.name} ${bad.problem === 'UNAVAILABLE' ? 'is no longer available' : bad.problem === 'OUT_OF_STOCK' ? 'is sold out' : 'has limited stock'}. Please review your basket.`,
      );

    // Where it goes.
    let address: AddressFields;
    let addressId: string | null = null;
    let saveAddress: Prisma.AddressUncheckedCreateInput | null = null;
    if (dto.addressId) {
      if (!actor.userId)
        throw new HttpException(
          'Sign in to use a saved address',
          HttpStatus.UNAUTHORIZED,
        );
      const saved = await this.repo.ownedAddress(dto.addressId, actor.userId);
      if (!saved)
        throw new HttpException('Address not found', HttpStatus.NOT_FOUND);
      address = saved;
      addressId = saved.id;
    } else if (dto.address) {
      address = { ...dto.address, label: dto.address.label ?? 'Home' };
      if (actor.userId) {
        saveAddress = {
          userId: actor.userId,
          label: dto.address.label ?? 'Home',
          recipientName: dto.address.recipientName,
          phone: dto.address.phone,
          thanaId: dto.address.thanaId,
          area: dto.address.area ?? null,
          line1: dto.address.line1,
          landmark: dto.address.landmark ?? null,
          postalCode: dto.address.postalCode ?? null,
        };
      }
    } else {
      throw new HttpException(
        'A delivery address is required',
        HttpStatus.BAD_REQUEST,
      );
    }

    const { subtotal, weight } = this.totals(lines);
    let discount: Money = ZERO;
    let freeDelivery = false;
    let coupon: { id: string; code: string; guestKey: string | null } | null =
      null;
    if (dto.couponCode) {
      const who = this.who(actor.userId, dto.customerPhone);
      const r = await this.coupons.evaluate(dto.couponCode, subtotal, who);
      discount = r.discount;
      freeDelivery = r.freeDelivery;
      coupon = { id: r.couponId, code: r.code, guestKey: who.guestKey ?? null };
    }
    const ship = await this.shipping.quote(
      address.thanaId,
      subtotal,
      weight,
      freeDelivery,
    );
    const total = add(subtract(subtotal, discount), ship.fee);

    try {
      const order = await this.repo.place({
        idempotencyKey: key,
        userId: actor.userId ?? null,
        customer: {
          name: dto.customerName,
          phone: dto.customerPhone,
          email: dto.customerEmail ?? null,
        },
        addressId,
        saveAddress,
        thanaId: address.thanaId,
        shippingAddress: {
          recipientName: address.recipientName,
          phone: address.phone,
          thanaId: address.thanaId,
          districtId: ship.districtId,
          divisionId: ship.divisionId,
          area: address.area ?? null,
          line1: address.line1,
          landmark: address.landmark ?? null,
          postalCode: address.postalCode ?? null,
        },
        paymentMethod: dto.paymentMethod,
        currency: CURRENCY,
        subtotal,
        discountTotal: discount,
        deliveryFee: ship.fee,
        total,
        notes: dto.notes ?? null,
        locale: actor.locale,
        coupon,
        cartId: cart?.id ?? null,
        lines: lines.map((l) => ({
          variantId: l.variantId,
          productId: l.productId,
          productName: l.name,
          variantName: l.variantLabel,
          sku: l.sku,
          imageUrl: l.imageUrl,
          unitPrice: l.unitPrice,
          quantity: l.quantity,
          lineTotal: l.lineTotal,
          madeToOrder: l.madeToOrder,
        })),
      });
      await this.announce(order, 'ORDER_PLACED', 'placed');
      return { order, replayed: false };
    } catch (e) {
      // Two requests with one key raced: the loser returns the winner's order.
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        const won = await this.repo.byKey(key);
        if (won) return { order: won, replayed: true };
      }
      throw e;
    }
  }

  /** Queue the customer's message(s) for an order event. Never throws. */
  private async announce(
    order: {
      id: string;
      orderNumber: string;
      customerName: string;
      customerPhone: string;
      customerEmail: string | null;
      total: { toString(): string };
      locale: Locale;
    },
    template: string,
    event: string,
    reason?: string,
  ) {
    const data = {
      name: order.customerName,
      orderNumber: order.orderNumber,
      total: order.total.toString(),
      reason,
    };
    const base = { template, locale: order.locale, data };
    await this.notifications.notify({
      ...base,
      key: `order:${order.id}:${event}:sms`,
      channel: 'SMS',
      to: order.customerPhone,
    });
    if (order.customerEmail)
      await this.notifications.notify({
        ...base,
        key: `order:${order.id}:${event}:email`,
        channel: 'EMAIL',
        to: order.customerEmail,
      });
  }

  mine(userId: string) {
    return this.repo.forUser(userId);
  }

  async getMine(orderNumber: string, userId: string) {
    const order = await this.repo.byNumber(orderNumber);
    if (!order || order.userId !== userId)
      throw new HttpException('Order not found', HttpStatus.NOT_FOUND);
    return this.customerView(order);
  }

  /** Guests find an order by its number and the phone it was placed with. */
  async track(orderNumber: string, phone: string) {
    const order = await this.repo.byNumber(orderNumber.toUpperCase());
    if (!order || order.customerPhone !== phone)
      throw new HttpException('Order not found', HttpStatus.NOT_FOUND);
    return this.customerView(order);
  }

  /** Internal notes and staff ids never reach a customer. */
  customerView<
    T extends {
      events: {
        type: string;
        fromStatus: unknown;
        toStatus: unknown;
        createdAt: Date;
      }[];
    },
  >(order: T) {
    return {
      ...order,
      events: order.events.map((e) => ({
        type: e.type,
        fromStatus: e.fromStatus,
        toStatus: e.toStatus,
        createdAt: e.createdAt,
      })),
    };
  }

  async cancelMine(orderNumber: string, userId: string, dto: CancelOrderDto) {
    const order = await this.repo.byNumber(orderNumber);
    if (!order || order.userId !== userId)
      throw new HttpException('Order not found', HttpStatus.NOT_FOUND);
    if (!customerCanCancel(order.status))
      throw conflict(
        'This order can no longer be cancelled online. Please contact us.',
      );
    const done = await this.repo.changeStatus(
      order.id,
      order.status,
      'CANCELLED',
      { type: 'CUSTOMER', id: userId },
      true,
      dto.reason ?? null,
    );
    if (!done) throw conflict('The order changed. Please reload.');
    const after = (await this.repo.byId(order.id))!;
    await this.announce(
      after,
      'ORDER_CANCELLED',
      'status:CANCELLED',
      dto.reason,
    );
    return this.customerView(after);
  }

  // ---- console -----------------------------------------------------------

  async adminList(q: OrderListQueryDto) {
    const take = q.pageSize ?? 20;
    const page = q.pageNumber ?? 1;
    const { rows, total } = await this.repo.list({
      status: q.status,
      searchTerm: q.searchTerm,
      take,
      skip: (page - 1) * take,
    });
    return {
      rows,
      meta: {
        pageNumber: page,
        pageSize: take,
        totalPages: Math.ceil(total / take),
        totalCount: total,
      },
    };
  }

  async adminGet(id: string) {
    const order = await this.repo.byId(id);
    if (!order)
      throw new HttpException('Order not found', HttpStatus.NOT_FOUND);
    return { ...order, nextStatuses: this.nextStatuses(order.status) };
  }

  /** What the console may offer: the map, minus what only the return flow sets. */
  private nextStatuses(status: OrderStatus) {
    return ORDER_TRANSITIONS[status].filter(
      (s) => !(RETURN_FLOW_ONLY as readonly string[]).includes(s),
    );
  }

  /** Cash handed over for a cash-on-delivery order, recorded with a reference. */
  async recordCash(id: string, dto: RecordCashDto, user: { id: string }) {
    const order = await this.repo.byId(id);
    if (!order)
      throw new HttpException('Order not found', HttpStatus.NOT_FOUND);
    if (order.paymentMethod !== 'COD')
      throw new HttpException(
        'Only cash-on-delivery orders are settled this way',
        HttpStatus.BAD_REQUEST,
      );
    // Money cannot have been collected before the goods left the shop.
    if (!['SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(order.status))
      throw conflict(
        'Cash can be recorded once the order has been handed to the courier',
      );
    const done = await this.repo.recordCash(
      order,
      dto.reference.trim(),
      user.id,
    );
    if (!done) throw conflict('This order is already marked as paid');
    await this.audit.record({
      entityType: 'Order',
      entityId: id,
      action: AuditAction.UPDATE,
      summary: `Order ${order.orderNumber}: cash ${order.total.toString()} ${order.currency} recorded (${dto.reference.trim()})`,
      oldValues: { paymentStatus: 'UNPAID' },
      newValues: { paymentStatus: 'PAID' },
    });
    return this.adminGet(id);
  }

  async changeStatus(
    id: string,
    dto: ChangeStatusDto,
    user: { id: string; permissions?: readonly string[] },
  ) {
    const order = await this.repo.byId(id);
    if (!order)
      throw new HttpException('Order not found', HttpStatus.NOT_FOUND);
    const to: OrderStatus = dto.status;
    if ((RETURN_FLOW_ONLY as readonly string[]).includes(to))
      throw new HttpException(
        'Returns are handled in the returns flow',
        HttpStatus.BAD_REQUEST,
      );
    if (!canTransition(order.status, to))
      throw conflict(`An order that is ${order.status} cannot become ${to}`);
    const needsReason = to === 'CANCELLED' || to === 'REJECTED';
    if (needsReason && !dto.note?.trim())
      throw new HttpException('Say why', HttpStatus.BAD_REQUEST);
    if (to === 'CANCELLED' && !user.permissions?.includes('orders.cancel'))
      throw new HttpException(
        'You are not allowed to cancel orders',
        HttpStatus.FORBIDDEN,
      );

    const done = await this.repo.changeStatus(
      id,
      order.status,
      to,
      { type: 'STAFF', id: user.id },
      (RESTOCKS as readonly string[]).includes(to),
      dto.note?.trim() || null,
    );
    if (!done)
      throw conflict(
        'The order changed while you were looking. Reload and try again.',
      );
    const template = templateForStatus(to);
    if (template)
      await this.announce(order, template, `status:${to}`, dto.note?.trim());
    await this.audit.record({
      entityType: 'Order',
      entityId: id,
      action: AuditAction.UPDATE,
      summary: `Order ${order.orderNumber}: ${order.status} → ${to}`,
      oldValues: { status: order.status },
      newValues: { status: to },
    });
    return (await this.repo.byId(id))!;
  }
}
