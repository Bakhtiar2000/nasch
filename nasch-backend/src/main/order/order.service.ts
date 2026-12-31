import { ConfigService } from '@nestjs/config';
import { addDays, dhakaDayStart, isIsoDate } from 'src/common/dhaka-time';
import { toCsv } from 'src/utils/csv';
import { linkKeys } from 'src/common/link-secrets';
import { tokenMatches, trackingToken, trackingUrl } from './tracking-link';
import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { Prisma, AuditAction, type Locale } from 'src/generated/prisma';
import { AnalyticsService } from 'src/main/analytics/analytics.service';
import { CartService, type PricedLine } from 'src/main/cart/cart.service';
import { CouponService } from 'src/main/coupon/coupon.service';
import {
  couponCustomer,
  type CouponCustomer,
} from 'src/main/coupon/coupon-rules';
import { NotificationService } from 'src/main/notification/notification.service';
import { templateForStatus } from 'src/main/notification/notification-templates';
import { CapacityService } from 'src/main/capacity/capacity.service';
import { AuditService, type AuditOrigin } from 'src/main/audit/audit.service';
import { SettingService } from 'src/main/setting/setting.service';
import { ShippingService } from 'src/main/shipping/shipping.service';
import { ZERO, add, subtract, sum, type Money } from 'src/utils/money';
import {
  BulkStatusDto,
  CancelOrderDto,
  CheckoutDto,
  type OrderChannel,
  StaffOrderDto,
  ChangeStatusDto,
  ONLINE_METHODS_NOT_YET,
  OrderExportQueryDto,
  HoldOrderDto,
  OrderFilterDto,
  OrderListQueryDto,
  QuoteDto,
  SaveQueueDto,
  ReleaseHoldDto,
  RecordCashDto,
} from './order.dto';
import type { AddressFields } from 'src/main/user/address-book';
import { OrderRepository, type OrderListFilter } from './order.repository';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  duplicateOf,
  duplicateReason,
  type DuplicateCandidate,
} from './order-duplicates';
import { BLOCKED_MESSAGE } from 'src/main/blocklist/blocklist-rules';
import { BotCheckService } from 'src/main/bot-check/bot-check.service';
import { OtpService } from 'src/main/auth/otp.service';
import { BlocklistService } from 'src/main/blocklist/blocklist.service';
import { assessRisk, riskHoldReason } from './order-risk';
import {
  filterProblem,
  MAX_QUEUES,
  normalizeFilter,
  queueNameKey,
  type OrderFilter,
} from './order-queue';
import {
  ALLOWED_WHILE_HELD,
  ORDER_TRANSITIONS,
  RESTOCKS,
  RETURN_FLOW_ONLY,
  canHold,
  canMove,
  customerCanCancel,
} from './order-status';
import type { OrderStatus } from 'src/generated/prisma';
import {
  quoteMismatch,
  quoteTotals,
  type QuotedLine,
} from 'src/main/quote/quote-rules';

const CURRENCY = 'BDT';

/** The street line of an order's address snapshot (JSON), or "". */
const lineOf = (address: unknown): string => {
  const line =
    address && typeof address === 'object'
      ? (address as { line1?: unknown }).line1
      : undefined;
  return typeof line === 'string' ? line : '';
};
const conflict = (m: string) => new HttpException(m, HttpStatus.CONFLICT);

/**
 * An order without what is internal (D-57): hold details, the risk score and
 * its reasons (D-91), and analytics keys. Every customer-facing read uses it.
 */
function internalStripped<T extends object>(order: T): T {
  const {
    holdReason: _reason,
    heldAt: _heldAt,
    heldById: _heldBy,
    riskScore: _riskScore,
    riskReasons: _riskReasons,
    visitorKey: _visitor,
    attribution: _attribution,
    ...rest
  } = order as T & Record<string, unknown>;
  return rest as T;
}

/** A phone or chat order entered in the console (M-66, D-97). */
interface StaffEntry {
  id: string;
  channel: OrderChannel;
  lines: { variantId: string; quantity: number }[];
  /** M-71 (D-103): the quote this order takes up, priced as it says or refused. */
  quote?: { id: string; percent: number; lines: QuotedLine[] };
}

interface Actor {
  userId?: string;
  cartToken?: string;
  locale: Locale;
  /** The connection, for the per-IP daily cap on texted codes. */
  ip?: string | null;
}

/** M-64 (D-96): what the customer reads when a code is needed or wrong. */
export const PHONE_CHECK_MESSAGE =
  'To place this cash-on-delivery order, enter the 6-digit code we just texted to your phone.';
export const PHONE_CODE_WRONG =
  'That code is not right or has expired. Check the text we sent, or ask for a new code.';

@Injectable()
export class OrderService {
  private readonly logger = new Logger(OrderService.name);

  constructor(
    private readonly repo: OrderRepository,
    private readonly cart: CartService,
    private readonly coupons: CouponService,
    private readonly shipping: ShippingService,
    private readonly settings: SettingService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
    private readonly capacity: CapacityService,
    private readonly config: ConfigService,
    private readonly analytics: AnalyticsService,
    private readonly blocklist: BlocklistService,
    private readonly botCheck: BotCheckService,
    private readonly otp: OtpService,
  ) {}

  private get links() {
    return linkKeys((name) => this.config.get<string>(name));
  }

  /** The signed link that opens this order without the phone (M-29). */
  trackingLink(order: {
    orderNumber: string;
    customerPhone: string;
    locale: string;
  }) {
    const secret = this.links.sign;
    if (!secret) return undefined;
    return trackingUrl(
      this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000',
      order.orderNumber,
      trackingToken(secret, order.orderNumber, order.customerPhone),
    );
  }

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
          // The early check knows only the account; placing the order
          // also matches phone, address and browser (D-94).
          couponCustomer({ userId: actor.userId }),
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
      needsDeliveryDate: this.capacity.needsDate(lines),
      deliveryDates: await this.capacity.availableDates(lines),
    };
  }

  async place(
    dto: CheckoutDto,
    key: string,
    actor: Actor,
    botToken?: unknown,
    staff?: StaffEntry,
  ) {
    // A retry (double click, dropped connection) returns the order already made.
    const replay = await this.repo.byKey(key);
    if (replay)
      return { order: this.ownReplay(replay, dto, actor), replayed: true };

    // D-93: a guest checkout passes the bot check (after the replay lookup,
    // so a retry with an already-spent token still gets its order back).
    if (!actor.userId && !staff) await this.botCheck.assert(botToken);

    if (
      !actor.userId &&
      !staff &&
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

    // Staff list the items of a phone or chat order (D-97); others buy their basket.
    const { cart, lines } = staff
      ? {
          cart: null,
          lines: await this.cart.linesFor(staff.lines, actor.locale),
        }
      : await this.basket(actor);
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

    const schedule = await this.capacity.validate(dto.deliveryDate, lines);

    const { subtotal, weight } = this.totals(lines);
    let discount: Money = ZERO;
    let freeDelivery = false;
    // A console order's source is its channel ("phone", "messenger"…; D-97).
    const { sessionKey, ...origin } = staff
      ? {
          attribution: undefined,
          trafficSource: staff.channel.toLowerCase(),
          trafficMedium: 'staff',
          trafficCampaign: null,
          visitorKey: null,
          sessionKey: null,
        }
      : this.analytics.orderAttribution(dto.attribution);
    let coupon: { id: string; code: string; who: CouponCustomer } | null = null;
    if (dto.couponCode) {
      // A per-customer limit counts the same account, phone, delivery
      // address or browser (M-61, D-94).
      const who = couponCustomer({
        userId: actor.userId,
        phone: dto.customerPhone,
        thanaId: address.thanaId,
        line1: address.line1,
        visitorKey: origin.visitorKey,
      });
      const r = await this.coupons.evaluate(dto.couponCode, subtotal, who);
      discount = r.discount;
      freeDelivery = r.freeDelivery;
      coupon = { id: r.couponId, code: r.code, who };
    }
    if (staff?.quote) {
      // The quote's discount is the only one: it was agreed for these prices.
      if (dto.couponCode)
        throw new HttpException(
          'An order from a quote takes no coupon',
          HttpStatus.BAD_REQUEST,
        );
      const changed = quoteMismatch(staff.quote.lines, lines);
      if (changed)
        throw conflict(
          `The price of ${changed} has changed since the quote was made. Make a new quote.`,
        );
      discount = quoteTotals(
        lines.map((l) => l.lineTotal),
        staff.quote.percent,
      ).discount;
    }
    const ship = await this.shipping.quote(
      address.thanaId,
      subtotal,
      weight,
      freeDelivery,
    );
    const total = add(subtract(subtotal, discount), ship.fee);

    // Blocked contacts may not order cash on delivery (M-59, D-92). Asked
    // before stock is claimed; the shopper is not told which detail matched.
    // Staff may take an order from a blocked contact by phone: that is the
    // way D-92 leaves open.
    if (dto.paymentMethod === 'COD' && !staff) {
      const blocked = await this.blocklist.matches({
        phone: dto.customerPhone,
        thanaId: address.thanaId,
        line1: address.line1,
        visitorKey: origin.visitorKey ?? null,
      });
      if (blocked.length) {
        this.logger.warn(`Cash order refused: blocked ${blocked.join(', ')}`);
        throw new HttpException(BLOCKED_MESSAGE, HttpStatus.FORBIDDEN);
      }
    }

    // A risky cash order confirms its phone by a texted code first (M-64, D-96).
    const phoneConfirmed =
      dto.paymentMethod === 'COD' &&
      !staff &&
      (await this.confirmPhoneIfRisky(dto, actor, {
        total,
        line1: address.line1,
        visitorKey: origin.visitorKey ?? null,
        maxLineQuantity: Math.max(0, ...lines.map((l) => l.quantity)),
      }));

    try {
      const order = await this.repo.place({
        ...origin,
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
        gift: dto.gift
          ? { message: dto.gift.message ?? null, from: dto.gift.from ?? null }
          : null,
        locale: actor.locale,
        deliveryDate: schedule.date,
        capacity: schedule.claims,
        coupon,
        cartId: cart?.id ?? null,
        placedBy: staff?.id ?? null,
        quoteId: staff?.quote?.id ?? null,
        lines: lines.map((l) => ({
          variantId: l.variantId,
          productId: l.productId,
          productName: l.name,
          variantName: l.variantLabel,
          sku: l.sku,
          imageUrl: l.imageUrl,
          unitPrice: l.unitPrice,
          campaignId: l.campaignId,
          quantity: l.quantity,
          lineTotal: l.lineTotal,
          madeToOrder: l.madeToOrder,
        })),
      });
      await this.announce(order, 'ORDER_PLACED', 'placed');
      await this.holdIfDuplicate(order.id, order.customerPhone);
      // Staff spoke to the customer: scored for the record, never held for it.
      await this.scoreRisk(order, phoneConfirmed, !staff);
      // The funnel's "order placed", written by the server (D-23); a console
      // order had no web visit, so it stays out of the funnel.
      if (!staff)
        await this.analytics.record('purchase', {
          orderId: order.id,
          value: order.total,
          currency: order.currency,
          locale: order.locale,
          visitorKey: origin.visitorKey,
          sessionKey,
          touch: {
            source: origin.trafficSource ?? '(unknown)',
            medium: origin.trafficMedium ?? '(unknown)',
            campaign: origin.trafficCampaign,
          },
        });
      return { order, replayed: false };
    } catch (e) {
      // Two requests with one key raced: the loser returns the winner's order.
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        const won = await this.repo.byKey(key);
        if (won)
          return { order: this.ownReplay(won, dto, actor), replayed: true };
      }
      throw e;
    }
  }

  /**
   * A replayed key returns the order only to whoever placed it: the same
   * signed-in customer, or a guest who sends the phone it was placed with
   * (what order tracking asks for). Anyone else holding the key, which
   * travels in a header and may sit in a proxy log, learns nothing: the
   * key was global, so it used to hand over a stranger's name, phone and
   * address (SECURITY_REVIEW 2026-12-29).
   */
  private ownReplay<T extends { userId: string | null; customerPhone: string }>(
    order: T,
    dto: CheckoutDto,
    actor: Actor,
  ): T {
    const same =
      order.userId === (actor.userId ?? null) &&
      (!!actor.userId || order.customerPhone === dto.customerPhone);
    if (!same)
      throw conflict(
        'This Idempotency-Key was already used for another order. Send a new key.',
      );
    return order;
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
      link: this.trackingLink(order),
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

  /** The customer's orders, without what is internal (see `internalStripped`). */
  async mine(userId: string) {
    return (await this.repo.forUser(userId)).map((o) => internalStripped(o));
  }

  async getMine(orderNumber: string, userId: string) {
    const order = await this.repo.byNumber(orderNumber);
    if (!order || order.userId !== userId)
      throw new HttpException('Order not found', HttpStatus.NOT_FOUND);
    return this.customerView(order);
  }

  /**
   * Guests find an order by its number and either the phone it was placed
   * with or the token from its signed link. Same 404 for every miss.
   */
  async track(orderNumber: string, proof: { phone?: string; token?: string }) {
    const order = await this.repo.byNumber(orderNumber.toUpperCase());
    const ok =
      !!order &&
      (proof.phone
        ? order.customerPhone === proof.phone
        : !!proof.token &&
          tokenMatches(
            this.links.verify,
            order.orderNumber,
            order.customerPhone,
            proof.token,
          ));
    if (!order || !ok)
      throw new HttpException('Order not found', HttpStatus.NOT_FOUND);
    return {
      ...this.customerView(order),
      trackingToken: trackingToken(
        this.links.sign,
        order.orderNumber,
        order.customerPhone,
      ),
    };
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
      ...internalStripped(order),
      events: order.events
        .filter((e) => e.type !== 'NOTE' && !e.type.startsWith('HOLD_'))
        .map((e) => ({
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
    const filter = normalizeFilter({ ...q });
    const problem = filterProblem(filter);
    if (problem) throw new HttpException(problem, HttpStatus.BAD_REQUEST);
    const { rows, total } = await this.repo.list({
      ...(filter as OrderListFilter),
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

  /**
   * Holds a new order for a person when it repeats one this phone placed a
   * few minutes ago: same address, same basket (D-61, R-24). The order is
   * already placed and stays placed; this never throws, so a failed check
   * costs a missed flag, never an order.
   */
  private async holdIfDuplicate(orderId: string, phone: string) {
    try {
      const minutes = await this.settings.get<number>(
        'order.duplicateWindowMinutes',
      );
      if (!minutes || minutes <= 0) return;
      const recent = await this.repo.recentFromPhone(
        phone,
        new Date(Date.now() - (minutes + 1) * 60_000),
      );
      const candidate = (o: (typeof recent)[number]): DuplicateCandidate => ({
        orderNumber: o.orderNumber,
        placedAt: o.placedAt,
        thanaId: o.thanaId,
        line1: lineOf(o.shippingAddress),
        lines: o.items,
      });
      const self = recent.find((o) => o.id === orderId);
      if (!self) return;
      const of = duplicateOf(
        candidate(self),
        recent.filter((o) => o.id !== orderId).map(candidate),
        minutes,
      );
      if (!of) return;
      await this.repo.placeHold(
        orderId,
        'system',
        duplicateReason(of.orderNumber, minutes),
        'SYSTEM',
      );
    } catch (e) {
      this.logger.warn(
        `Duplicate-order check skipped: ${e instanceof Error ? e.message : 'unknown error'}`,
      );
    }
  }

  /**
   * Scores a cash-on-delivery order (M-58, D-91) and holds it for a call at
   * or above the owner's threshold. Like the duplicate check it never throws:
   * a failed check costs a missing score, never an order. An order already
   * held (a duplicate) keeps that hold; its score is still recorded.
   */
  private async scoreRisk(
    order: {
      id: string;
      paymentMethod: string;
      customerPhone: string;
      customerName: string;
      total: Money;
      shippingAddress: unknown;
      visitorKey: string | null;
      userId: string | null;
      items: { quantity: number }[];
    },
    phoneConfirmed = false,
    mayHold = true,
  ) {
    if (order.paymentMethod !== 'COD') return;
    try {
      const [risk, holdAt] = await Promise.all([
        this.assessCashOrder({
          orderId: order.id,
          phone: order.customerPhone,
          customerName: order.customerName,
          total: order.total,
          line1: lineOf(order.shippingAddress),
          visitorKey: order.visitorKey,
          maxLineQuantity: Math.max(0, ...order.items.map((i) => i.quantity)),
          signedIn: order.userId !== null,
        }),
        this.settings.get<number>('order.riskHoldScore'),
      ]);
      const reasons = phoneConfirmed
        ? [
            ...risk.reasons,
            { points: 0, text: 'Phone number confirmed with a texted code' },
          ]
        : risk.reasons;
      await this.repo.saveRisk(order.id, risk.score, reasons);
      if (mayHold && holdAt > 0 && risk.score >= holdAt)
        await this.repo.placeHold(
          order.id,
          'system',
          riskHoldReason(risk),
          'SYSTEM',
        );
    } catch (e) {
      this.logger.warn(
        `Risk check skipped: ${e instanceof Error ? e.message : 'unknown error'}`,
      );
    }
  }

  /** The risk of a cash order, before or after it is saved (D-91). */
  private async assessCashOrder(o: {
    orderId: string | null;
    phone: string;
    customerName: string;
    total: Money;
    line1: string;
    visitorKey: string | null;
    maxLineQuantity: number;
    signedIn: boolean;
  }) {
    const now = Date.now();
    const [history, phones, highValue] = await Promise.all([
      this.repo.riskHistory(
        o.phone,
        o.orderId ?? '',
        new Date(now - 24 * 3_600_000),
      ),
      o.visitorKey
        ? this.repo.phonesOnDevice(
            o.visitorKey,
            new Date(now - 7 * 86_400_000),
            o.phone,
          )
        : Promise.resolve(1),
      this.settings.get<number>('order.riskHighValue'),
    ]);
    return assessRisk(
      {
        history,
        phonesOnDevice: Math.max(1, phones),
        total: o.total,
        customerName: o.customerName,
        line1: o.line1,
        maxLineQuantity: o.maxLineQuantity,
        signedIn: o.signedIn,
      },
      highValue,
    );
  }

  /** An order staff take by phone or chat (M-66, D-97), or from a quote (M-71, D-103). */
  placeByStaff(
    dto: StaffOrderDto,
    key: string,
    staffId: string,
    quote?: StaffEntry['quote'],
  ) {
    const { channel, lines, ...order } = dto;
    return this.place(order, key, { locale: 'en' }, undefined, {
      id: staffId,
      channel,
      lines,
      quote,
    });
  }

  /**
   * M-64 (D-96): at or above `order.phoneCheckScore`, a cash order is placed
   * only with the code texted to its phone. Without a code the code is sent
   * and the answer is 428; a wrong or spent code is 422. True when confirmed.
   * A signed-in customer ordering to their own verified number is not asked.
   */
  private async confirmPhoneIfRisky(
    dto: CheckoutDto,
    actor: Actor,
    o: {
      total: Money;
      line1: string;
      visitorKey: string | null;
      maxLineQuantity: number;
    },
  ): Promise<boolean> {
    const at = await this.settings.get<number>('order.phoneCheckScore');
    if (!at) return false;
    if (
      actor.userId &&
      (await this.repo.verifiedPhone(actor.userId)) === dto.customerPhone
    )
      return false;
    const risk = await this.assessCashOrder({
      orderId: null,
      phone: dto.customerPhone,
      customerName: dto.customerName,
      total: o.total,
      line1: o.line1,
      visitorKey: o.visitorKey,
      maxLineQuantity: o.maxLineQuantity,
      signedIn: !!actor.userId,
    });
    if (risk.score < at) return false;
    const target = { type: 'phone', value: dto.customerPhone } as const;
    if (!dto.phoneCode) {
      // Per number (3 in 10 min) and per connection per day: SMS pumping.
      await this.otp.issue(target, 'CONFIRM_ORDER', actor.ip ?? null);
      throw new HttpException(
        PHONE_CHECK_MESSAGE,
        HttpStatus.PRECONDITION_REQUIRED,
      );
    }
    if (!(await this.otp.verify(target, 'CONFIRM_ORDER', dto.phoneCode)))
      throw new HttpException(
        PHONE_CODE_WRONG,
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    return true;
  }

  // ---- saved queues (D-59) -------------------------------------------------

  /**
   * A stored filter checked again as it is read: the enums or the rules may
   * have changed since it was saved. Null when it no longer passes.
   */
  private storedFilter(json: unknown): OrderFilter | null {
    if (!json || typeof json !== 'object' || Array.isArray(json)) return null;
    const dto = plainToInstance(OrderFilterDto, json);
    const errors = validateSync(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    if (errors.length) return null;
    const f = normalizeFilter({ ...dto });
    return filterProblem(f) ? null : f;
  }

  /** Every queue with how many orders it holds right now. */
  async queues() {
    const rows = await this.repo.queues();
    return Promise.all(
      rows.map(async (r) => {
        const filters = this.storedFilter(r.filters);
        return {
          id: r.id,
          name: r.name,
          filters: filters ?? {},
          count: filters
            ? await this.repo.count(filters as OrderListFilter)
            : null,
          problem: filters
            ? null
            : 'Its filters no longer apply; delete it and save it again',
        };
      }),
    );
  }

  async createQueue(dto: SaveQueueDto, userId: string) {
    const filters = normalizeFilter({ ...dto.filters });
    if (!Object.keys(filters).length)
      throw new HttpException(
        'Choose at least one filter before saving a queue',
        HttpStatus.BAD_REQUEST,
      );
    const problem = filterProblem(filters);
    if (problem) throw new HttpException(problem, HttpStatus.BAD_REQUEST);
    if ((await this.repo.queueCount()) >= MAX_QUEUES)
      throw new HttpException(
        `There are already ${MAX_QUEUES} queues; delete one first`,
        HttpStatus.BAD_REQUEST,
      );
    const name = dto.name.trim().replace(/\s+/g, ' ');
    try {
      const q = await this.repo.createQueue({
        name,
        nameKey: queueNameKey(name),
        filters,
        createdById: userId,
      });
      return {
        id: q.id,
        name: q.name,
        filters,
        count: await this.repo.count(filters as OrderListFilter),
        problem: null,
      };
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      )
        throw new HttpException(
          'A queue with that name already exists',
          HttpStatus.CONFLICT,
        );
      throw e;
    }
  }

  async deleteQueue(id: string) {
    if (!(await this.repo.queueById(id)))
      throw new HttpException('Queue not found', HttpStatus.NOT_FOUND);
    await this.repo.deleteQueue(id);
    return { id };
  }

  async adminGet(id: string) {
    const order = await this.repo.byId(id);
    if (!order)
      throw new HttpException('Order not found', HttpStatus.NOT_FOUND);
    return {
      ...order,
      nextStatuses: this.nextStatuses(order.status, !!order.heldAt),
      canHold: !order.heldAt && canHold(order.status),
      // Which of its phone, address and browser are blocked (D-92).
      blocked: await this.blocklist.forOrder(order),
    };
  }

  /**
   * What the console may offer: the map, minus what only the return flow
   * sets, minus what a held order may not do.
   */
  private nextStatuses(status: OrderStatus, held: boolean) {
    return ORDER_TRANSITIONS[status].filter(
      (s) =>
        !(RETURN_FLOW_ONLY as readonly string[]).includes(s) &&
        (!held || ALLOWED_WHILE_HELD.includes(s)),
    );
  }

  /** Puts an order on hold (D-57): it waits until someone releases it. */
  async hold(id: string, dto: HoldOrderDto, user: { id: string }) {
    const order = await this.repo.byId(id);
    if (!order)
      throw new HttpException('Order not found', HttpStatus.NOT_FOUND);
    if (order.heldAt) throw conflict('This order is already on hold');
    if (!canHold(order.status))
      throw conflict(`An order that is ${order.status} cannot be put on hold`);
    if (!(await this.repo.placeHold(id, user.id, dto.reason)))
      throw conflict(
        'The order changed while you were looking. Reload and try again.',
      );
    await this.audit.record({
      entityType: 'Order',
      entityId: id,
      action: AuditAction.UPDATE,
      summary: `Order ${order.orderNumber} put on hold`,
      oldValues: { held: false },
      newValues: { held: true, holdReason: dto.reason },
    });
    return this.adminGet(id);
  }

  async releaseHold(id: string, dto: ReleaseHoldDto, user: { id: string }) {
    const order = await this.repo.byId(id);
    if (!order)
      throw new HttpException('Order not found', HttpStatus.NOT_FOUND);
    if (!order.heldAt) throw conflict('This order is not on hold');
    if (!(await this.repo.releaseHold(id, user.id, dto.note?.trim() || null)))
      throw conflict(
        'The order changed while you were looking. Reload and try again.',
      );
    await this.audit.record({
      entityType: 'Order',
      entityId: id,
      action: AuditAction.UPDATE,
      summary: `Order ${order.orderNumber} released from hold`,
      oldValues: { held: true, holdReason: order.holdReason },
      newValues: { held: false },
    });
    return this.adminGet(id);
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
    if (!canMove(order.status, to, !!order.heldAt))
      throw conflict(
        order.heldAt && ORDER_TRANSITIONS[order.status].includes(to)
          ? `This order is on hold (${order.holdReason}). Release it before moving it on.`
          : `An order that is ${order.status} cannot become ${to}`,
      );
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

  // ---- console extras (M-23) ---------------------------------------------

  async addNote(id: string, note: string, actorId: string) {
    const order = await this.repo.byId(id);
    if (!order)
      throw new HttpException('Order not found', HttpStatus.NOT_FOUND);
    await this.repo.addNote(id, actorId, note.trim());
    return this.adminGet(id);
  }

  /**
   * The same status change for many orders. Each goes through the single-order
   * path (map, compare-and-set, restock, message, audit) on its own; one that
   * cannot move is reported, not fatal.
   */
  async bulkStatus(
    dto: BulkStatusDto,
    user: { id: string; permissions?: readonly string[] },
  ) {
    const results: { id: string; ok: boolean; message?: string }[] = [];
    for (const id of [...new Set(dto.ids)]) {
      try {
        await this.changeStatus(
          id,
          { status: dto.status, note: dto.note },
          user,
        );
        results.push({ id, ok: true });
      } catch (e) {
        results.push({
          id,
          ok: false,
          message: e instanceof HttpException ? e.message : 'Could not update',
        });
      }
    }
    return {
      updated: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      results,
    };
  }

  /** Orders placed on Dhaka days `from`..`to` as CSV (UTF-8 with BOM). */
  async exportCsv(q: OrderExportQueryDto, origin: AuditOrigin) {
    if (!isIsoDate(q.from) || !isIsoDate(q.to) || q.from > q.to)
      throw new HttpException(
        'Choose a valid date range',
        HttpStatus.BAD_REQUEST,
      );
    if (addDays(q.from, 92) < q.to)
      throw new HttpException(
        'Export at most 93 days at a time',
        HttpStatus.BAD_REQUEST,
      );
    const rows = await this.repo.forExport({
      status: q.status,
      from: dhakaDayStart(q.from),
      to: dhakaDayStart(addDays(q.to, 1)),
      take: 20_000,
    });
    type Ship = {
      recipientName?: string;
      phone?: string;
      thanaId?: string;
      line1?: string;
      area?: string | null;
      postalCode?: string | null;
    };
    const ships = rows.map((r) => (r.shippingAddress ?? {}) as Ship);
    const places = new Map(
      (
        await this.repo.thanaNames([
          ...new Set(
            ships.map((a) => a.thanaId).filter((x): x is string => !!x),
          ),
        ])
      ).map((t) => [t.id, t]),
    );
    const header = [
      'Order',
      'Placed (Dhaka)',
      'Status',
      'Payment',
      'Payment status',
      'Customer',
      'Phone',
      'Email',
      'Items',
      'Units',
      'Subtotal',
      'Discount',
      'Delivery fee',
      'Total',
      'Currency',
      'Coupon',
      'Deliver on',
      'Recipient',
      'Recipient phone',
      'Address',
      'Thana',
      'District',
    ];
    const body = rows.map((r, i) => {
      const a = ships[i];
      const place = a.thanaId ? places.get(a.thanaId) : undefined;
      const at = new Date(r.placedAt.getTime() + 6 * 3_600_000)
        .toISOString()
        .slice(0, 16)
        .replace('T', ' ');
      return [
        r.orderNumber,
        at,
        r.status,
        r.paymentMethod,
        r.paymentStatus,
        r.customerName,
        r.customerPhone,
        r.customerEmail,
        r.items.map((l) => `${l.sku} x${l.quantity}`).join('; '),
        r.items.reduce((n, l) => n + l.quantity, 0),
        r.subtotal.toString(),
        r.discountTotal.toString(),
        r.deliveryFee.toString(),
        r.total.toString(),
        r.currency,
        r.couponCode,
        r.deliveryDate ? r.deliveryDate.toISOString().slice(0, 10) : '',
        a.recipientName,
        a.phone,
        [a.line1, a.area, a.postalCode].filter(Boolean).join(', '),
        place?.name,
        place?.district.name,
      ];
    });
    // Personal data leaving the console is always on the record (SECURITY.md §6).
    await this.audit.record(
      {
        action: AuditAction.READ,
        entityType: 'Order',
        summary: `Exported ${rows.length} orders (${q.from} to ${q.to}${q.status ? `, ${q.status}` : ''}) to CSV`,
      },
      { origin },
    );
    return {
      filename: `nasch-orders-${q.from}-to-${q.to}.csv`,
      csv: toCsv(header, body),
      count: rows.length,
    };
  }
}
