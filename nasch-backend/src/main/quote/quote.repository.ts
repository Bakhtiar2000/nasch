import { Injectable } from '@nestjs/common';
import type { Money } from 'src/utils/money';
import { PrismaService } from 'src/prisma/prisma.service';

const VIEW = {
  id: true,
  number: true,
  leadId: true,
  status: true,
  discountPercent: true,
  subtotal: true,
  discountTotal: true,
  total: true,
  currency: true,
  validUntil: true,
  note: true,
  createdAt: true,
  lead: {
    select: {
      number: true,
      name: true,
      company: true,
      phone: true,
      email: true,
    },
  },
  order: { select: { id: true, orderNumber: true } },
  lines: {
    orderBy: { productName: 'asc' },
    select: {
      variantId: true,
      productName: true,
      variantName: true,
      sku: true,
      quantity: true,
      unitPrice: true,
      lineTotal: true,
    },
  },
} as const;

@Injectable()
export class QuoteRepository {
  constructor(private readonly prisma: PrismaService) {}

  lead(id: string) {
    return this.prisma.lead.findUnique({
      where: { id },
      select: { id: true, number: true, status: true },
    });
  }

  create(data: {
    leadId: string;
    discountPercent: number;
    subtotal: Money;
    discountTotal: Money;
    total: Money;
    validUntil: Date;
    note: string | null;
    createdById: string;
    lines: {
      variantId: string;
      productName: string;
      variantName: string | null;
      sku: string;
      quantity: number;
      unitPrice: Money;
      lineTotal: Money;
    }[];
  }) {
    const { lines, ...quote } = data;
    return this.prisma.quote.create({
      data: { ...quote, lines: { create: lines } },
      select: { id: true, number: true },
    });
  }

  get(id: string) {
    return this.prisma.quote.findUnique({ where: { id }, select: VIEW });
  }

  forLead(leadId: string) {
    return this.prisma.quote.findMany({
      where: { leadId },
      orderBy: { createdAt: 'desc' },
      select: VIEW,
    });
  }

  /** Compare-and-set: only an open quote is withdrawn. */
  async withdraw(id: string) {
    const r = await this.prisma.quote.updateMany({
      where: { id, status: 'OPEN' },
      data: { status: 'WITHDRAWN' },
    });
    return r.count === 1;
  }
}
