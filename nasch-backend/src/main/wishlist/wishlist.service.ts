import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { Locale } from 'src/generated/prisma';
import { ProductService } from 'src/main/product/product.service';
import { WishlistRepository } from './wishlist.repository';

/** Enough for any real customer; stops a script filling the table. */
export const WISHLIST_LIMIT = 100;

@Injectable()
export class WishlistService {
  constructor(
    private readonly repo: WishlistRepository,
    private readonly products: ProductService,
  ) {}

  /** Saved products that are still on sale, priced now (never a stored price). */
  async list(userId: string, locale: Locale) {
    return this.products.cardsFor(await this.repo.productIds(userId), locale);
  }

  ids(userId: string) {
    return this.repo.productIds(userId);
  }

  async add(userId: string, productId: string) {
    if (!(await this.repo.isPublic(productId)))
      throw new HttpException('Product not found', HttpStatus.NOT_FOUND);
    if ((await this.repo.count(userId)) >= WISHLIST_LIMIT)
      throw new HttpException(
        `A wishlist holds up to ${WISHLIST_LIMIT} products. Remove one first.`,
        HttpStatus.CONFLICT,
      );
    await this.repo.add(userId, productId);
    return this.repo.productIds(userId);
  }

  async remove(userId: string, productId: string) {
    await this.repo.remove(userId, productId);
    return this.repo.productIds(userId);
  }
}
