import { Injectable } from '@nestjs/common';
import { Prisma, ProductStatus } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

export const lineInclude = {
  variant: {
    include: {
      product: {
        include: {
          translations: true,
          images: { orderBy: { sortOrder: 'asc' } },
        },
      },
      options: { include: { option: true } },
    },
  },
} satisfies Prisma.CartItemInclude;

export type CartItemRow = Prisma.CartItemGetPayload<{
  include: typeof lineInclude;
}>;

@Injectable()
export class CartRepository {
  constructor(private readonly prisma: PrismaService) {}

  byUser(userId: string) {
    return this.prisma.cart.findUnique({ where: { userId } });
  }
  byGuestToken(guestToken: string) {
    return this.prisma.cart.findUnique({ where: { guestToken } });
  }
  createFor(data: { userId?: string; guestToken?: string }) {
    return this.prisma.cart.create({ data });
  }
  items(cartId: string) {
    return this.prisma.cartItem.findMany({
      where: { cartId },
      orderBy: { createdAt: 'asc' },
      include: lineInclude,
    });
  }
  /** Variants with what pricing needs, for a staff-entered order (D-97). */
  variantsWithProduct(ids: string[]) {
    return this.prisma.productVariant.findMany({
      where: { id: { in: ids } },
      include: lineInclude.variant.include,
    });
  }
  /** A variant a shopper may buy: active, in an active product. */
  buyableVariant(variantId: string) {
    return this.prisma.productVariant.findFirst({
      where: {
        id: variantId,
        status: ProductStatus.ACTIVE,
        product: { status: ProductStatus.ACTIVE },
      },
      select: { id: true, stockQuantity: true },
    });
  }
  /** A change to the basket is activity: abandoned-cart timing starts from it. */
  private touch(cartId: string, visitorKey?: string | null) {
    return this.prisma.cart.update({
      where: { id: cartId },
      data: { updatedAt: new Date(), ...(visitorKey ? { visitorKey } : {}) },
    });
  }
  upsertItem(
    cartId: string,
    variantId: string,
    quantity: number,
    visitorKey?: string | null,
  ) {
    return this.prisma.$transaction([
      this.prisma.cartItem.upsert({
        where: { cartId_variantId: { cartId, variantId } },
        create: { cartId, variantId, quantity },
        update: { quantity },
      }),
      this.touch(cartId, visitorKey),
    ]);
  }
  currentQuantity(cartId: string, variantId: string) {
    return this.prisma.cartItem
      .findUnique({ where: { cartId_variantId: { cartId, variantId } } })
      .then((r) => r?.quantity ?? 0);
  }
  removeItem(cartId: string, variantId: string) {
    return this.prisma.$transaction([
      this.prisma.cartItem.deleteMany({ where: { cartId, variantId } }),
      this.touch(cartId),
    ]);
  }
  clear(cartId: string) {
    return this.prisma.cartItem.deleteMany({ where: { cartId } });
  }
  deleteCart(id: string) {
    return this.prisma.cart.delete({ where: { id } });
  }
  stockOf(variantIds: string[]) {
    return this.prisma.productVariant.findMany({
      where: { id: { in: variantIds } },
      select: { id: true, stockQuantity: true },
    });
  }
  replaceItems(
    cartId: string,
    lines: { variantId: string; quantity: number }[],
  ) {
    return this.prisma.$transaction([
      this.prisma.cartItem.deleteMany({ where: { cartId } }),
      this.prisma.cartItem.createMany({
        data: lines.map((l) => ({ cartId, ...l })),
      }),
      this.touch(cartId),
    ]);
  }
}
