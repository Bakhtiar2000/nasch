import { Injectable } from '@nestjs/common';
import type { BlockKind, Prisma } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';
import type { BlockKey } from './blocklist-rules';

@Injectable()
export class BlocklistRepository {
  constructor(private readonly prisma: PrismaService) {}

  async matching(keys: BlockKey[]): Promise<{ id: string; kind: BlockKind }[]> {
    if (!keys.length) return [];
    return this.prisma.blockedContact.findMany({
      where: { OR: keys.map((k) => ({ kind: k.kind, key: k.key })) },
      select: { id: true, kind: true },
    });
  }

  /** What an order was sent to, for blocking from it. */
  async orderContact(orderId: string) {
    const o = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        orderNumber: true,
        customerPhone: true,
        thanaId: true,
        shippingAddress: true,
        visitorKey: true,
      },
    });
    if (!o) return null;
    const thana = await this.prisma.thana.findUnique({
      where: { id: o.thanaId },
      select: { name: true },
    });
    return { ...o, thanaName: thana?.name };
  }

  /** Adds entries; ones already there are left as they were. */
  async add(
    rows: {
      kind: BlockKind;
      key: string;
      label: string;
      reason: string;
      orderId: string | null;
      createdById: string;
    }[],
  ) {
    await this.prisma.blockedContact.createMany({
      data: rows,
      skipDuplicates: true,
    });
    return this.prisma.blockedContact.findMany({
      where: { OR: rows.map((r) => ({ kind: r.kind, key: r.key })) },
      select: LIST,
    });
  }

  async list(searchTerm: string | undefined, skip: number, take: number) {
    const where: Prisma.BlockedContactWhereInput = searchTerm
      ? {
          OR: [
            { label: { contains: searchTerm, mode: 'insensitive' } },
            { reason: { contains: searchTerm, mode: 'insensitive' } },
          ],
        }
      : {};
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.blockedContact.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        select: LIST,
      }),
      this.prisma.blockedContact.count({ where }),
    ]);
    return { rows, total };
  }

  /** The entry, or null when there was none. */
  async remove(id: string) {
    const { count } = await this.prisma.blockedContact.deleteMany({
      where: { id },
    });
    return count === 1;
  }
}

// The key is internal: a browser's is an HMAC staff never need to see.
const LIST = {
  id: true,
  kind: true,
  label: true,
  reason: true,
  orderId: true,
  createdById: true,
  createdAt: true,
} as const;
