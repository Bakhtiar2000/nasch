import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { addDays, asDbDate, dhakaDate } from 'src/common/dhaka-time';
import { AuditAction } from 'src/generated/prisma';
import { AuditService } from 'src/main/audit/audit.service';
import { CartService } from 'src/main/cart/cart.service';
import { OPEN as OPEN_LEAD } from 'src/main/lead/lead-status';
import { LeadService } from 'src/main/lead/lead.service';
import { OrderService } from 'src/main/order/order.service';
import { CreateQuoteDto, QuoteOrderDto } from './quote.dto';
import { QuoteRepository } from './quote.repository';
import { DEFAULT_VALID_DAYS, quoteRef, quoteTotals } from './quote-rules';

const fail = (status: HttpStatus, message: string) =>
  new HttpException(message, status);

const taka = (v: { toFixed: (n: number) => string }) => `৳${v.toFixed(2)}`;

/**
 * Quotes for corporate and bulk leads (M-71, D-103). A quote is priced by
 * the same pricing service as the shop, with one bulk discount on top, and
 * becomes an order through the console order path, which prices it again and
 * refuses it if anything changed. The order claims the quote in its own
 * transaction, so a quote is ordered once.
 */
@Injectable()
export class QuoteService {
  constructor(
    private readonly repo: QuoteRepository,
    private readonly cart: CartService,
    private readonly orders: OrderService,
    private readonly leads: LeadService,
    private readonly audit: AuditService,
  ) {}

  async create(leadId: string, dto: CreateQuoteDto, staffId: string) {
    const lead = await this.repo.lead(leadId);
    if (!lead) throw fail(HttpStatus.NOT_FOUND, 'Lead not found');
    if (!OPEN_LEAD.includes(lead.status))
      throw fail(HttpStatus.CONFLICT, 'Only an open lead can be quoted');
    const lines = await this.cart.linesFor(dto.lines, 'en');
    const bad = lines.find((l) => l.problem !== null);
    if (bad)
      throw fail(
        HttpStatus.CONFLICT,
        bad.problem === 'UNAVAILABLE'
          ? `${bad.name} is not on sale`
          : `Only ${bad.stock ?? 0} of ${bad.name} in stock: lower the quantity or restock first`,
      );
    const percent = dto.discountPercent ?? 0;
    const t = quoteTotals(
      lines.map((l) => l.lineTotal),
      percent,
    );
    const validUntil = addDays(
      dhakaDate(new Date()),
      dto.validDays ?? DEFAULT_VALID_DAYS,
    );
    const q = await this.repo.create({
      leadId,
      discountPercent: percent,
      subtotal: t.subtotal,
      discountTotal: t.discount,
      total: t.total,
      validUntil: asDbDate(validUntil),
      note: dto.note || null,
      createdById: staffId,
      lines: lines.map((l) => ({
        variantId: l.variantId,
        productName: l.name,
        variantName: l.variantLabel,
        sku: l.sku,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        lineTotal: l.lineTotal,
      })),
    });
    const ref = quoteRef(q.number);
    await this.leads.note(
      leadId,
      {
        type: 'NOTE',
        note: `Quote ${ref}: ${lines.length} item(s), ${taka(t.total)} before delivery${percent ? ` (${percent}% off)` : ''}, valid until ${validUntil}`,
      },
      staffId,
    );
    await this.audit.record({
      entityType: 'Quote',
      entityId: q.id,
      action: AuditAction.CREATE,
      summary: `Quote ${ref} made for lead L-${lead.number}`,
      newValues: {
        total: t.total.toFixed(2),
        discountPercent: percent,
        validUntil,
      },
    });
    return this.get(q.id);
  }

  async get(id: string) {
    const q = await this.repo.get(id);
    if (!q) throw fail(HttpStatus.NOT_FOUND, 'Quote not found');
    return view(q);
  }

  async forLead(leadId: string) {
    return (await this.repo.forLead(leadId)).map(view);
  }

  async withdraw(id: string) {
    const q = await this.repo.get(id);
    if (!q) throw fail(HttpStatus.NOT_FOUND, 'Quote not found');
    if (!(await this.repo.withdraw(id)))
      throw fail(
        HttpStatus.CONFLICT,
        `This quote is ${q.status.toLowerCase()}`,
      );
    await this.audit.record({
      entityType: 'Quote',
      entityId: id,
      action: AuditAction.UPDATE,
      summary: `Quote ${quoteRef(q.number)} withdrawn`,
      oldValues: { status: q.status },
      newValues: { status: 'WITHDRAWN' },
    });
    return this.get(id);
  }

  /** Place the quote as an order; the lead it came from is converted to it. */
  async order(id: string, dto: QuoteOrderDto, key: string, staffId: string) {
    const q = await this.repo.get(id);
    if (!q) throw fail(HttpStatus.NOT_FOUND, 'Quote not found');
    if (q.status === 'WITHDRAWN')
      throw fail(HttpStatus.CONFLICT, 'This quote was withdrawn');
    // An ordered quote still goes through: a retry with the same key gets
    // its order back, anything else is refused by the claim.
    if (
      q.status === 'OPEN' &&
      dhakaDate(new Date()) > q.validUntil.toISOString().slice(0, 10)
    )
      throw fail(
        HttpStatus.CONFLICT,
        'This quote has expired. Make a new one at today’s prices.',
      );
    const result = await this.orders.placeByStaff(
      {
        ...dto,
        lines: q.lines.map((l) => ({
          variantId: l.variantId,
          quantity: l.quantity,
        })),
      },
      key,
      staffId,
      {
        id: q.id,
        percent: q.discountPercent,
        lines: q.lines.map((l) => ({
          variantId: l.variantId,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
        })),
      },
    );
    if (!result.replayed) {
      await this.audit.record({
        entityType: 'Quote',
        entityId: id,
        action: AuditAction.UPDATE,
        summary: `Quote ${quoteRef(q.number)} ordered as ${result.order.orderNumber}`,
        oldValues: { status: 'OPEN' },
        newValues: { status: 'ORDERED', orderNumber: result.order.orderNumber },
      });
      // The lead closes with it when it is still open; a lead already
      // closed stays as staff left it.
      try {
        await this.leads.convert(
          q.leadId,
          { orderNumber: result.order.orderNumber },
          staffId,
        );
      } catch (e) {
        if (!(e instanceof HttpException)) throw e;
      }
    }
    return result;
  }
}

type Row = NonNullable<Awaited<ReturnType<QuoteRepository['get']>>>;

const view = (q: Row) => ({
  ...q,
  ref: quoteRef(q.number),
  validUntil: q.validUntil.toISOString().slice(0, 10),
  subtotal: q.subtotal.toFixed(2),
  discountTotal: q.discountTotal.toFixed(2),
  total: q.total.toFixed(2),
  lines: q.lines.map((l) => ({
    ...l,
    unitPrice: l.unitPrice.toFixed(2),
    lineTotal: l.lineTotal.toFixed(2),
  })),
});
