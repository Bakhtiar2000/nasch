import { HttpException, HttpStatus } from '@nestjs/common';
import type { Prisma } from 'src/generated/prisma';
import { allocateSale, releaseSale } from './lot-ledger';

type Tx = Prisma.TransactionClient;

/**
 * Take stock out for a sale. Claimed, never read-then-written: the WHERE holds
 * the quantity, so two buyers of the last unit cannot both win. The movement is
 * written in the same transaction, so stock and ledger cannot disagree.
 */
export async function claimStock(
  tx: Tx,
  variantId: string,
  quantity: number,
  orderId: string,
  label: string,
): Promise<number> {
  const { count } = await tx.productVariant.updateMany({
    where: { id: variantId, stockQuantity: { gte: quantity } },
    data: { stockQuantity: { decrement: quantity } },
  });
  if (count !== 1)
    throw new HttpException(
      `${label} is no longer available in that quantity`,
      HttpStatus.CONFLICT,
    );
  const after = await tx.productVariant.findUniqueOrThrow({
    where: { id: variantId },
    select: { stockQuantity: true },
  });
  const balance = after.stockQuantity ?? 0;
  await allocateSale(
    tx,
    variantId,
    quantity,
    orderId,
    balance + quantity,
    label,
  );
  await tx.stockMovement.create({
    data: {
      variantId,
      type: 'SALE',
      quantity: -quantity,
      balanceAfter: balance,
      orderId,
    },
  });
  return balance;
}

/** Put stock back (cancelled or rejected order). */
export async function restoreStock(
  tx: Tx,
  variantId: string,
  quantity: number,
  orderId: string,
  actorId?: string,
): Promise<void> {
  const row = await tx.productVariant.findUnique({
    where: { id: variantId },
    select: { stockQuantity: true },
  });
  if (!row || row.stockQuantity === null) return; // made to order: nothing was taken
  const after = await tx.productVariant.update({
    where: { id: variantId },
    data: { stockQuantity: { increment: quantity } },
    select: { stockQuantity: true },
  });
  await tx.stockMovement.create({
    data: {
      variantId,
      type: 'CANCEL_RESTORE',
      quantity,
      balanceAfter: after.stockQuantity ?? 0,
      orderId,
      actorId,
    },
  });
  await releaseSale(tx, orderId, variantId);
}
