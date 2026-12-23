import { HttpException, HttpStatus } from '@nestjs/common';
import type { Prisma } from 'src/generated/prisma';
import { asDbDate } from 'src/common/dhaka-time';

type Tx = Prisma.TransactionClient;

export interface CapacityClaim {
  ruleId: string;
  ruleName: string;
  dailyMax: number;
  quantity: number;
}

/**
 * Take kitchen capacity for a delivery day. One statement inserts or adds to
 * the day's row only while it stays within the daily maximum, so concurrent
 * orders cannot overbook; the claim is recorded so a cancel returns exactly it.
 */
export async function claimCapacity(
  tx: Tx,
  orderId: string,
  date: string,
  claims: CapacityClaim[],
): Promise<void> {
  const day = asDbDate(date);
  for (const c of [...claims].sort((a, b) =>
    a.ruleId.localeCompare(b.ruleId),
  )) {
    const n =
      c.quantity <= c.dailyMax
        ? await tx.$executeRaw`
          INSERT INTO "production_capacity_uses" ("ruleId", "date", "used")
          VALUES (${c.ruleId}, ${date}::date, ${c.quantity})
          ON CONFLICT ("ruleId", "date") DO UPDATE
            SET "used" = "production_capacity_uses"."used" + EXCLUDED."used"
            WHERE "production_capacity_uses"."used" + EXCLUDED."used" <= ${c.dailyMax}`
        : 0;
    if (n !== 1)
      throw new HttpException(
        `We cannot make any more ${c.ruleName} for ${date}. Please choose another day.`,
        HttpStatus.CONFLICT,
      );
    await tx.orderCapacityClaim.create({
      data: { orderId, ruleId: c.ruleId, date: day, quantity: c.quantity },
    });
  }
}

/** Give back what an order took (cancel / reject). Safe to call twice. */
export async function releaseCapacity(tx: Tx, orderId: string): Promise<void> {
  const claims = await tx.orderCapacityClaim.findMany({ where: { orderId } });
  for (const c of claims) {
    await tx.$executeRaw`
      UPDATE "production_capacity_uses" SET "used" = GREATEST("used" - ${c.quantity}, 0)
      WHERE "ruleId" = ${c.ruleId} AND "date" = ${c.date.toISOString().slice(0, 10)}::date`;
  }
  await tx.orderCapacityClaim.deleteMany({ where: { orderId } });
}
