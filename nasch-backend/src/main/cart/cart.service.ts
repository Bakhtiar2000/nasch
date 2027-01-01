import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { pickTranslation } from 'src/common/translation';
import type { Cart, Locale } from 'src/generated/prisma';
import { PricingService } from 'src/main/pricing/pricing.service';
import { AnalyticsService } from 'src/main/analytics/analytics.service';
import { cardImage } from 'src/main/product/product-rules';
import { ZERO, lineTotal, sum, type Money } from 'src/utils/money';
import {
  MAX_LINE_QUANTITY,
  STAFF_MAX_LINE_QUANTITY,
  fitQuantity,
  maxFor,
  mergeQuantities,
  type LineProblem,
} from './cart-rules';
import { CartRepository, type CartItemRow } from './cart.repository';

export interface PricedLine {
  variantId: string;
  productId: string;
  slug: string;
  name: string;
  variantLabel: string | null;
  sku: string;
  imageUrl: string | null;
  unitPrice: Money;
  compareAtPrice: Money | null;
  /** The campaign that set `unitPrice`, recorded on the order line. */
  campaignId: string | null;
  quantity: number;
  lineTotal: Money;
  weightGrams: number;
  stock: number | null;
  madeToOrder: boolean;
  productTypeId: string;
  categoryId: string;
  leadTimeHours: number;
  /** Why the line cannot be bought as it stands. */
  problem: LineProblem | null;
}

const hash = (token: string) =>
  createHash('sha256').update(token).digest('hex');
const stockLimited = (s: number | null) => s !== null;

@Injectable()
export class CartService {
  constructor(
    private readonly repo: CartRepository,
    private readonly pricing: PricingService,
    private readonly analytics: AnalyticsService,
  ) {}

  /**
   * The caller's cart. A signed-in customer has one by account; a guest by the
   * token their browser keeps (stored only hashed). Signing in with a guest
   * token merges that basket in and retires the token.
   */
  async resolve(
    userId: string | undefined,
    token: string | undefined,
    create: boolean,
  ) {
    let newToken: string | undefined;
    const guest = token ? await this.repo.byGuestToken(hash(token)) : null;
    let cart: Cart | null = null;
    if (userId) {
      cart =
        (await this.repo.byUser(userId)) ??
        (create || guest ? await this.repo.createFor({ userId }) : null);
      if (cart && guest && guest.id !== cart.id) {
        await this.merge(cart.id, guest.id);
      }
    } else if (guest) {
      cart = guest;
    } else if (create) {
      // The browser may bring its own 256-bit token (validated upstream);
      // otherwise the server mints one and hands it back once.
      const own = token ?? (newToken = randomBytes(32).toString('hex'));
      cart = await this.repo.createFor({ guestToken: hash(own) });
    }
    return { cart, newToken, mergedGuest: !!(userId && guest) };
  }

  private async merge(accountCartId: string, guestCartId: string) {
    const [a, g] = await Promise.all([
      this.repo.items(accountCartId),
      this.repo.items(guestCartId),
    ]);
    const stocks = await this.repo.stockOf([
      ...a.map((i) => i.variantId),
      ...g.map((i) => i.variantId),
    ]);
    const stock = new Map(stocks.map((s) => [s.id, s.stockQuantity]));
    const merged = mergeQuantities(a, g, (id) => stock.get(id) ?? null).filter(
      (l) => maxFor(stock.get(l.variantId) ?? null) > 0,
    );
    await this.repo.replaceItems(accountCartId, merged);
    await this.repo.deleteCart(guestCartId);
  }

  /** Price every line from the one pricing service; flag what cannot be bought. */
  priceLines(
    items: Pick<CartItemRow, 'quantity' | 'variant'>[],
    locale: Locale,
    cap: number = MAX_LINE_QUANTITY,
  ): PricedLine[] {
    return items.map((row) => {
      const v = row.variant;
      const p = v.product;
      const buyable = v.status === 'ACTIVE' && p.status === 'ACTIVE';
      const priced = this.pricing.priceVariant(v, p.id);
      const fit = buyable
        ? fitQuantity(row.quantity, v.stockQuantity, cap)
        : { quantity: 0, problem: 'UNAVAILABLE' as LineProblem };
      const quantity = fit.problem === 'REDUCED' ? fit.quantity : row.quantity;
      const label = v.options
        .map((o) => (locale === 'bn' && o.option.labelBn) || o.option.label)
        .join(' · ');
      return {
        variantId: v.id,
        productId: p.id,
        slug: p.slug,
        name: pickTranslation(p.translations, locale)?.name ?? p.slug,
        variantLabel: label || null,
        sku: v.sku,
        imageUrl: cardImage(p.images, v.id),
        unitPrice: priced.price,
        compareAtPrice: priced.compareAtPrice,
        campaignId: priced.campaign?.id ?? null,
        quantity,
        lineTotal: lineTotal(priced.price, quantity),
        weightGrams: v.weightGrams,
        productTypeId: p.productTypeId,
        categoryId: p.categoryId,
        leadTimeHours: p.leadTimeHours,
        stock: v.stockQuantity,
        madeToOrder: !stockLimited(v.stockQuantity),
        problem: fit.problem,
      };
    });
  }

  async view(
    userId: string | undefined,
    token: string | undefined,
    locale: Locale,
    create = false,
  ) {
    const { cart, newToken, mergedGuest } = await this.resolve(
      userId,
      token,
      create,
    );
    const items = cart ? await this.repo.items(cart.id) : [];
    const lines = this.priceLines(items, locale);
    const buyable = lines.filter(
      (l) => l.problem === null || l.problem === 'REDUCED',
    );
    return {
      token: newToken ?? null,
      guestTokenRetired: mergedGuest,
      lines,
      itemCount: sum(lines.map((l) => l.quantity)).toNumber(),
      subtotal: buyable.length ? sum(buyable.map((l) => l.lineTotal)) : ZERO,
      canCheckout: lines.length > 0 && lines.every((l) => l.problem === null),
    };
  }

  async add(
    userId: string | undefined,
    token: string | undefined,
    variantId: string,
    quantity: number,
    locale: Locale,
    visitorId?: string,
  ) {
    const { cart, newToken } = await this.resolve(userId, token, true);
    const variant = await this.repo.buyableVariant(variantId);
    if (!variant)
      throw new HttpException(
        'This item is not available',
        HttpStatus.NOT_FOUND,
      );
    const have = await this.repo.currentQuantity(cart!.id, variantId);
    const fit = fitQuantity(have + quantity, variant.stockQuantity);
    if (fit.problem === 'OUT_OF_STOCK')
      throw new HttpException('This item is sold out', HttpStatus.CONFLICT);
    // A guest basket remembers its browser (D-114); an account basket is
    // already the account's.
    const visitorKey = userId ? null : this.analytics.visitorKeyOf(visitorId);
    await this.repo.upsertItem(cart!.id, variantId, fit.quantity, visitorKey);
    const view = await this.view(userId, newToken ?? token, locale);
    return {
      ...view,
      token: newToken ?? null,
      adjusted: fit.problem === 'REDUCED',
    };
  }

  async setQuantity(
    userId: string | undefined,
    token: string | undefined,
    variantId: string,
    quantity: number,
    locale: Locale,
  ) {
    const { cart } = await this.resolve(userId, token, false);
    if (!cart) throw new HttpException('Cart not found', HttpStatus.NOT_FOUND);
    const variant = await this.repo.buyableVariant(variantId);
    if (!variant)
      throw new HttpException(
        'This item is not available',
        HttpStatus.NOT_FOUND,
      );
    const fit = fitQuantity(
      Math.min(quantity, MAX_LINE_QUANTITY),
      variant.stockQuantity,
    );
    if (fit.problem === 'OUT_OF_STOCK')
      throw new HttpException('This item is sold out', HttpStatus.CONFLICT);
    await this.repo.upsertItem(cart.id, variantId, fit.quantity);
    return this.view(userId, token, locale);
  }

  async remove(
    userId: string | undefined,
    token: string | undefined,
    variantId: string,
    locale: Locale,
  ) {
    const { cart } = await this.resolve(userId, token, false);
    if (cart) await this.repo.removeItem(cart.id, variantId);
    return this.view(userId, token, locale);
  }

  /** The caller's current basket rows, for checkout. */
  /**
   * Priced lines for items staff list on a phone or chat order (D-97): the
   * same pricing and stock flags as a basket, repeated items added together.
   */
  async linesFor(
    wanted: { variantId: string; quantity: number }[],
    locale: Locale,
  ): Promise<PricedLine[]> {
    const qty = new Map<string, number>();
    for (const w of wanted)
      qty.set(w.variantId, (qty.get(w.variantId) ?? 0) + w.quantity);
    const variants = await this.repo.variantsWithProduct([...qty.keys()]);
    if (variants.length !== qty.size)
      throw new HttpException(
        'One of the items no longer exists. Search for it again.',
        HttpStatus.BAD_REQUEST,
      );
    const byId = new Map(variants.map((v) => [v.id, v]));
    return this.priceLines(
      [...qty.entries()].map(([id, quantity]) => ({
        variant: byId.get(id)!,
        quantity,
      })),
      locale,
      STAFF_MAX_LINE_QUANTITY,
    );
  }

  async currentItems(userId: string | undefined, token: string | undefined) {
    const { cart } = await this.resolve(userId, token, false);
    return { cart, items: cart ? await this.repo.items(cart.id) : [] };
  }

  clear(cartId: string) {
    return this.repo.clear(cartId);
  }
}
