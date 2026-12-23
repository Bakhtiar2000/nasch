import { HttpException, HttpStatus } from '@nestjs/common';
import type { Prisma } from 'src/generated/prisma';
import { dhakaDate } from 'src/common/dhaka-time';
import { planSale, planShrink, type LotRow } from './lot-rules';

type Tx = Prisma.TransactionClient;

/**
 * Lot bookkeeping inside a stock transaction. Callers have already changed
 * (and so row-locked) the variant's stockQuantity, which serialises everyone
 * touching that variant's lots. The deferred trigger re-checks
 * Σ remaining ≤ stockQuantity at commit.
 */
export async function lotsOf(tx: Tx, variantId: string): Promise<LotRow[]> {
  const rows = await tx.inventoryBatch.findMany({
    where: { variantId, remaining: { gt: 0 } },
    select: { id: true, remaining: true, expiresOn: true, createdAt: true },
  });
  return rows.map((r) => ({
    ...r,
    expiresOn: r.expiresOn ? r.expiresOn.toISOString().slice(0, 10) : null,
  }));
}

async function take(tx: Tx, batchId: string, quantity: number) {
  const { count } = await tx.inventoryBatch.updateMany({
    where: { id: batchId, remaining: { gte: quantity } },
    data: { remaining: { decrement: quantity } },
  });
  if (count !== 1)
    throw new HttpException(
      'Stock changed while saving. Try again.',
      HttpStatus.CONFLICT,
    );
}

/** FEFO allocation of a sale; refuses a sale that only expired lots could cover. */
export async function allocateSale(
  tx: Tx,
  variantId: string,
  quantity: number,
  orderId: string,
  stockBefore: number,
  label: string,
) {
  const lots = await lotsOf(tx, variantId);
  if (lots.length === 0) return;
  const inLots = lots.reduce((n, l) => n + l.remaining, 0);
  const plan = planSale(
    lots,
    quantity,
    stockBefore - inLots,
    dhakaDate(new Date()),
  );
  if (!plan)
    throw new HttpException(
      `${label} is no longer available in that quantity`,
      HttpStatus.CONFLICT,
    );
  for (const t of plan.takes) {
    await take(tx, t.batchId, t.quantity);
    await tx.batchAllocation.create({
      data: { batchId: t.batchId, orderId, variantId, quantity: t.quantity },
    });
  }
}

/** A cancelled sale gives its units back to the lots they came from. */
export async function releaseSale(tx: Tx, orderId: string, variantId: string) {
  const open = await tx.batchAllocation.findMany({
    where: { orderId, variantId, releasedAt: null },
  });
  for (const a of open) {
    await tx.inventoryBatch.update({
      where: { id: a.batchId },
      data: { remaining: { increment: a.quantity } },
    });
    await tx.batchAllocation.update({
      where: { id: a.id },
      data: { releasedAt: new Date() },
    });
  }
}

/** After stock went down outside a sale, keep the lots within it. */
export async function shrinkLots(tx: Tx, variantId: string, newStock: number) {
  const lots = await lotsOf(tx, variantId);
  for (const t of planShrink(lots, newStock, dhakaDate(new Date())))
    await take(tx, t.batchId, t.quantity);
}
