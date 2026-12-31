import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { AuditAction, type BlockKind } from 'src/generated/prisma';
import { AuditService } from 'src/main/audit/audit.service';
import { blockLabel, contactKeys, type Contact } from './blocklist-rules';
import { BlocklistRepository } from './blocklist.repository';

const PAGE = 20;

const lineOf = (address: unknown): string => {
  const line =
    address && typeof address === 'object'
      ? (address as { line1?: unknown }).line1
      : undefined;
  return typeof line === 'string' ? line : '';
};

/**
 * Contacts that may not place a cash-on-delivery order (M-59, D-92):
 * known prank callers and serial refusers. Checkout asks `matches`; staff
 * block from an order (its phone, address and browser) or a reported phone.
 */
@Injectable()
export class BlocklistService {
  constructor(
    private readonly repo: BlocklistRepository,
    private readonly audit: AuditService,
  ) {}

  /** The kinds of entry this contact matches; empty when none. */
  async matches(c: Contact): Promise<BlockKind[]> {
    const rows = await this.repo.matching(contactKeys(c));
    return [...new Set(rows.map((r) => r.kind))];
  }

  /** The entries an order's contact matches, for the console. */
  async forOrder(order: {
    customerPhone: string;
    thanaId: string;
    shippingAddress: unknown;
    visitorKey: string | null;
  }) {
    return this.repo.matching(
      contactKeys({
        phone: order.customerPhone,
        thanaId: order.thanaId,
        line1: lineOf(order.shippingAddress),
        visitorKey: order.visitorKey,
      }),
    );
  }

  async blockFromOrder(
    orderId: string,
    kinds: BlockKind[],
    reason: string,
    actorId: string,
  ) {
    const o = await this.repo.orderContact(orderId);
    if (!o) throw new HttpException('Order not found', HttpStatus.NOT_FOUND);
    const contact = {
      phone: o.customerPhone,
      thanaId: o.thanaId,
      line1: lineOf(o.shippingAddress),
      visitorKey: o.visitorKey,
      orderNumber: o.orderNumber,
      thanaName: o.thanaName,
    };
    const keys = contactKeys(contact).filter((k) => kinds.includes(k.kind));
    if (!keys.length)
      throw new HttpException(
        'This order has no browser to block (it was placed without one)',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    const rows = await this.repo.add(
      keys.map((k) => ({
        ...k,
        label: blockLabel(k.kind, contact),
        reason,
        orderId,
        createdById: actorId,
      })),
    );
    await this.record(
      orderId,
      `Blocked from ${o.orderNumber}: ${keys.map((k) => k.kind.toLowerCase()).join(', ')}`,
      { kinds: keys.map((k) => k.kind), reason },
    );
    return rows;
  }

  async blockPhone(phone: string, reason: string, actorId: string) {
    const rows = await this.repo.add([
      {
        kind: 'PHONE',
        key: phone,
        label: blockLabel('PHONE', {
          phone,
          thanaId: '',
          line1: '',
          visitorKey: null,
        }),
        reason,
        orderId: null,
        createdById: actorId,
      },
    ]);
    await this.record(rows[0].id, `Blocked phone ${rows[0].label}`, {
      kinds: ['PHONE'],
      reason,
    });
    return rows[0];
  }

  async list(searchTerm: string | undefined, pageNumber = 1) {
    const { rows, total } = await this.repo.list(
      searchTerm,
      (pageNumber - 1) * PAGE,
      PAGE,
    );
    return {
      rows,
      meta: {
        pageNumber,
        pageSize: PAGE,
        totalPages: Math.ceil(total / PAGE),
        totalCount: total,
      },
    };
  }

  async remove(id: string) {
    if (!(await this.repo.remove(id)))
      throw new HttpException('Entry not found', HttpStatus.NOT_FOUND);
    await this.record(id, 'Unblocked', { removed: true }, AuditAction.DELETE);
    return { id };
  }

  private record(
    entityId: string,
    summary: string,
    newValues: Record<string, unknown>,
    action: AuditAction = AuditAction.CREATE,
  ) {
    return this.audit.record({
      entityType: 'BlockedContact',
      entityId,
      action,
      summary,
      newValues,
    });
  }
}
