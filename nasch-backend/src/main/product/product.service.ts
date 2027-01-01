import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttributeKind,
  AttributeRole,
  AuditAction,
  Locale,
  Prisma,
  ProductStatus,
} from 'src/generated/prisma';
import { isLive } from 'src/main/collection/collection.service';
import { slugify, uniqueSlug } from 'src/common/slug';
import { ContentService } from 'src/main/content/content.service';
import { pickTranslation } from 'src/common/translation';
import { AuditService } from 'src/main/audit/audit.service';
import { CategoryService } from 'src/main/category/category.service';
import { PricingService } from 'src/main/pricing/pricing.service';
import { canSeeCosts } from 'src/main/team/access';
import type { TUser as AuthUser } from 'src/interface/token.type';
import { eachId } from 'src/utils/bulk';
import {
  AdminProductQueryDto,
  type AdminProductSort,
  BulkProductStatusDto,
  PublicProductQueryDto,
  SaveProductDto,
} from './product.dto';
import {
  cardImage,
  productProblems,
  withDefaultVariant,
  type DraftProduct,
  type TypeShape,
} from './product-rules';
import {
  ProductRepository,
  type ProductCard,
  type ProductDetail,
} from './product.repository';
import {
  EXCLUDE_PREFIX,
  FREE_FROM_ATTRIBUTES,
  NONE_OPTION,
  freeFromCount,
  freeFromWhere,
} from './free-from';
import {
  MIN_CUSTOMERS,
  TOGETHER_CACHE_MAX,
  TOGETHER_CACHE_MS,
  TOGETHER_LIMIT,
  TOGETHER_WINDOW_DAYS,
  TtlCache,
} from './bought-together';

const inStock = (v: { stockQuantity: number | null }) =>
  v.stockQuantity === null || v.stockQuantity > 0;

/** The storefront's listing orders, each paged in SQL (D-60). */
const LIST_SORTS = new Set([
  'featured',
  'newest',
  'name',
  'price_asc',
  'price_desc',
] as const);
type ListSort = typeof LIST_SORTS extends Set<infer T> ? T : never;

@Injectable()
export class ProductService {
  constructor(
    private readonly repo: ProductRepository,
    private readonly categories: CategoryService,
    private readonly pricing: PricingService,
    private readonly audit: AuditService,
    private readonly content: ContentService,
  ) {}

  // =====================================================================
  // Admin
  // =====================================================================

  private async shape(productTypeId: string): Promise<TypeShape> {
    const type = await this.repo.typeShape(productTypeId);
    if (!type) throw new BadRequestException('Unknown product type');
    return {
      attributes: type.attributes.map((a) => ({
        attributeId: a.attributeId,
        key: a.attribute.key,
        name: a.attribute.name,
        kind: a.attribute.kind,
        role: a.attribute.role,
        isMulti: a.attribute.isMulti,
        isRequired: a.isRequired,
        optionIds: new Set(a.attribute.options.map((o) => o.id)),
        noneOptionId: a.attribute.options.find((o) => o.value === NONE_OPTION)
          ?.id,
      })),
    };
  }

  async save(id: string | null, dto: SaveProductDto, user: AuthUser) {
    const existing = id ? await this.repo.findDetail(id, false) : null;
    if (id && !existing) throw new NotFoundException('Product not found');
    if (!(await this.repo.category(dto.categoryId)))
      throw new BadRequestException('Unknown category');
    if (existing && existing.productTypeId !== dto.productTypeId)
      throw new BadRequestException(
        'A product cannot change its type; create a new product instead',
      );

    const variants = withDefaultVariant(
      dto.variants.map((v) => ({ ...v, status: v.status })),
    );
    const draft: DraftProduct = {
      status: dto.status,
      fulfilmentMode: dto.fulfilmentMode,
      translations: dto.translations,
      variants: variants.map((v) => ({
        id: v.id,
        sku: v.sku,
        price: v.price,
        compareAtPrice: v.compareAtPrice ?? null,
        stockQuantity: v.stockQuantity ?? null,
        isDefault: v.isDefault,
        status: v.status,
        options: v.options,
      })),
      values: dto.attributes,
      images: dto.images.map((i) => ({ url: i.url, variantSku: i.variantSku })),
    };
    const problems = productProblems(
      draft,
      await this.shape(dto.productTypeId),
    );
    if (problems.length)
      throw new BadRequestException({ message: problems[0], problems });

    // A variant id must belong to this product.
    if (id) {
      const own = new Set((await this.repo.variantIdsOf(id)).map((v) => v.id));
      if (dto.variants.some((v) => v.id && !own.has(v.id)))
        throw new BadRequestException(
          'A variant does not belong to this product',
        );
    } else if (dto.variants.some((v) => v.id)) {
      throw new BadRequestException('A new product cannot reference variants');
    }

    const name = (
      dto.translations.find((t) => t.locale === Locale.en) ??
      dto.translations[0]
    ).name;
    let slug = existing?.slug ?? '';
    if (dto.slug && slugify(dto.slug) !== slug) {
      slug = slugify(dto.slug);
      if (await this.repo.slugTaken(slug, id ?? undefined))
        throw new ConflictException('That slug is already used');
    } else if (!slug) {
      slug = await uniqueSlug(name, (s) => this.repo.slugTaken(s), 'product');
    }

    const mayEditCosts = canSeeCosts(user);
    const goingLive = dto.status === ProductStatus.ACTIVE;
    const publishedAt = goingLive
      ? (existing?.publishedAt ?? new Date())
      : (existing?.publishedAt ?? null);

    const savedId = await this.repo.save(
      id,
      {
        slug,
        categoryId: dto.categoryId,
        productTypeId: dto.productTypeId,
        status: dto.status,
        fulfilmentMode: dto.fulfilmentMode,
        leadTimeHours: dto.leadTimeHours ?? 0,
        shelfLifeDays: dto.shelfLifeDays ?? null,
        // Lots only make sense for stock on a shelf.
        trackBatches:
          dto.fulfilmentMode !== 'MADE_TO_ORDER' && (dto.trackBatches ?? false),
        isFeatured: dto.isFeatured ?? false,
        badges: [...new Set(dto.badges ?? [])],
        publishedAt,
        noindex: dto.noindex ?? false,
      },
      dto.translations.map((t) => ({
        locale: t.locale,
        name: t.name.trim(),
        shortDescription: t.shortDescription?.trim() || null,
        description: t.description?.trim() || null,
        storageInstructions: t.storageInstructions?.trim() || null,
        metaTitle: t.metaTitle?.trim() || null,
        metaDescription: t.metaDescription?.trim() || null,
      })),
      variants.map((v, i) => ({
        id: v.id,
        sku: v.sku.trim(),
        price: v.price,
        compareAtPrice: v.compareAtPrice || null,
        // Cost is written only by someone allowed to see it; otherwise untouched.
        ...(mayEditCosts && { costPrice: v.costPrice || null }),
        stockQuantity:
          dto.fulfilmentMode === 'MADE_TO_ORDER'
            ? null
            : (v.stockQuantity ?? 0),
        lowStockThreshold: v.lowStockThreshold ?? 5,
        weightGrams: v.weightGrams ?? 0,
        isDefault: !!v.isDefault,
        status: v.status,
        sortOrder: i,
        options: v.options,
      })),
      dto.images,
      await this.valueRows(dto),
    );

    // A product that has been on sale keeps its old address working (D-84).
    if (existing && existing.slug !== slug && existing.publishedAt)
      await this.content.followRename(
        `/product/${existing.slug}`,
        `/product/${slug}`,
        user.id,
      );

    await this.audit.record({
      entityType: 'Product',
      entityId: savedId,
      action: id ? AuditAction.UPDATE : AuditAction.CREATE,
      summary: `Product "${name}" ${id ? 'updated' : 'created'} (${dto.status})`,
      newValues: { status: dto.status, variants: dto.variants.length },
      oldValues: existing ? { status: existing.status } : undefined,
    });
    return this.adminGet(savedId, user);
  }

  private async valueRows(dto: SaveProductDto) {
    const rows: Prisma.ProductAttributeValueCreateManyProductInput[] = [];
    const type = await this.repo.typeShape(dto.productTypeId);
    const kinds = new Map(
      type!.attributes.map((a) => [a.attributeId, a.attribute.kind]),
    );
    for (const v of dto.attributes) {
      const kind = kinds.get(v.attributeId);
      if (kind === AttributeKind.SELECT)
        for (const optionId of v.optionIds ?? [])
          rows.push({ attributeId: v.attributeId, optionId });
      else if (kind === AttributeKind.NUMBER)
        rows.push({ attributeId: v.attributeId, valueNumber: v.valueNumber });
      else if (kind === AttributeKind.TEXT)
        rows.push({
          attributeId: v.attributeId,
          valueText: v.valueText?.trim(),
        });
      else rows.push({ attributeId: v.attributeId, valueBool: v.valueBool });
    }
    return rows;
  }

  async adminGet(id: string, user: AuthUser) {
    const p = await this.repo.findDetail(id, canSeeCosts(user));
    if (!p) throw new NotFoundException('Product not found');
    return {
      id: p.id,
      slug: p.slug,
      status: p.status,
      categoryId: p.categoryId,
      productTypeId: p.productTypeId,
      fulfilmentMode: p.fulfilmentMode,
      leadTimeHours: p.leadTimeHours,
      shelfLifeDays: p.shelfLifeDays,
      trackBatches: p.trackBatches,
      isFeatured: p.isFeatured,
      badges: p.badges,
      publishedAt: p.publishedAt,
      noindex: p.noindex,
      translations: p.translations,
      variants: p.variants.map((v) => ({
        ...v,
        options: v.options.map((o) => ({
          attributeId: o.attributeId,
          optionId: o.optionId,
        })),
      })),
      images: p.images.map((i) => ({
        url: i.url,
        altEn: i.altEn,
        altBn: i.altBn,
        variantSku: i.variantId
          ? (p.variants.find((v) => v.id === i.variantId)?.sku ?? null)
          : null,
      })),
      attributes: this.groupValues(p),
    };
  }

  private groupValues(p: ProductDetail) {
    const by = new Map<
      string,
      {
        attributeId: string;
        optionIds: string[];
        valueNumber: string | null;
        valueText: string | null;
        valueBool: boolean | null;
      }
    >();
    for (const v of p.attributes) {
      const cur = by.get(v.attributeId) ?? {
        attributeId: v.attributeId,
        optionIds: [],
        valueNumber: null,
        valueText: null,
        valueBool: null,
      };
      if (v.optionId) cur.optionIds.push(v.optionId);
      if (v.valueNumber) cur.valueNumber = v.valueNumber.toString();
      if (v.valueText) cur.valueText = v.valueText;
      if (v.valueBool !== null) cur.valueBool = v.valueBool;
      by.set(v.attributeId, cur);
    }
    return [...by.values()];
  }

  async adminList(q: AdminProductQueryDto) {
    const where: Prisma.ProductWhereInput = {
      ...(q.status && { status: q.status }),
      ...(q.categoryId && { categoryId: q.categoryId }),
      ...(q.searchTerm?.trim() && {
        OR: [
          {
            translations: {
              some: {
                name: { contains: q.searchTerm.trim(), mode: 'insensitive' },
              },
            },
          },
          {
            variants: {
              some: {
                sku: { contains: q.searchTerm.trim(), mode: 'insensitive' },
              },
            },
          },
          { slug: { contains: slugify(q.searchTerm), mode: 'insensitive' } },
        ],
      }),
    };
    const page = q.pageNumber ?? 1;
    const size = q.pageSize ?? 20;
    const { rows, total } = await this.repo.adminList({
      where,
      orderBy: productOrderBy(q.sortBy),
      skip: (page - 1) * size,
      take: size,
    });
    return {
      meta: {
        pageNumber: page,
        pageSize: size,
        totalPages: Math.max(1, Math.ceil(total / size)),
        totalCount: total,
      },
      data: rows.map((p) => {
        const t = pickTranslation(p.translations, Locale.en);
        const prices = p.variants.map((v) => Number(v.price));
        const tracked = p.variants.filter((v) => v.stockQuantity !== null);
        return {
          id: p.id,
          slug: p.slug,
          name: t?.name ?? p.slug,
          status: p.status,
          isFeatured: p.isFeatured,
          badges: p.badges,
          category:
            pickTranslation(p.category.translations, Locale.en)?.name ??
            p.category.slug,
          image: p.images[0]?.url ?? null,
          variantCount: p.variants.length,
          priceFrom: prices.length ? Math.min(...prices).toFixed(2) : null,
          stock: tracked.length
            ? tracked.reduce((n, v) => n + (v.stockQuantity ?? 0), 0)
            : null,
          lowStock: p.variants.some(
            (v) =>
              v.stockQuantity !== null &&
              v.stockQuantity <= v.lowStockThreshold,
          ),
          updatedAt: p.updatedAt,
        };
      }),
    };
  }

  async archive(id: string, user: AuthUser) {
    const p = await this.repo.findDetail(id, false);
    if (!p) throw new NotFoundException('Product not found');
    await this.repo.setStatus(id, ProductStatus.ARCHIVED);
    await this.audit.record({
      entityType: 'Product',
      entityId: id,
      action: AuditAction.UPDATE,
      summary: `Product "${p.slug}" archived`,
      oldValues: { status: p.status },
      newValues: { status: ProductStatus.ARCHIVED },
      userId: user.id,
    });
  }

  /**
   * One product's status on its own (the console's bulk action). Archiving
   * goes through `archive`; publishing keeps the first publish date.
   */
  async changeStatus(id: string, status: ProductStatus, user: AuthUser) {
    const p = await this.repo.findDetail(id, false);
    if (!p) throw new NotFoundException('Product not found');
    if (p.status === status) return;
    if (status === ProductStatus.ARCHIVED) return this.archive(id, user);
    const live = status === ProductStatus.ACTIVE;
    await this.repo.setStatus(
      id,
      status,
      live ? (p.publishedAt ?? new Date()) : undefined,
    );
    await this.audit.record({
      entityType: 'Product',
      entityId: id,
      action: AuditAction.UPDATE,
      summary: `Product "${p.slug}" ${live ? 'published' : 'moved to draft'}`,
      oldValues: { status: p.status },
      newValues: { status },
      userId: user.id,
    });
  }

  /** Several products, each through `changeStatus`. */
  bulkStatus(dto: BulkProductStatusDto, user: AuthUser) {
    return eachId(dto.ids, (id) => this.changeStatus(id, dto.status, user));
  }

  // =====================================================================
  // Public
  // =====================================================================

  private card(p: ProductCard, locale: Locale) {
    const t = pickTranslation(p.translations, locale);
    const variants = p.variants;
    const def = variants.find((v) => v.isDefault) ?? variants[0];
    const priced = variants.map((v) => ({
      v,
      p: this.pricing.priceVariant(v, p.id),
    }));
    const cheapest = priced.sort((a, b) => a.p.price.comparedTo(b.p.price))[0];
    const distinct = new Set(priced.map((x) => x.p.price.toString())).size > 1;
    return {
      id: p.id,
      slug: p.slug,
      name: t?.name ?? p.slug,
      shortDescription: t?.shortDescription ?? null,
      category: {
        slug: p.category.slug,
        name:
          pickTranslation(p.category.translations, locale)?.name ??
          p.category.slug,
      },
      image: cardImage(p.images, def?.id ?? null),
      price: cheapest ? cheapest.p.price.toFixed(2) : null,
      priceFrom: distinct,
      compareAtPrice: cheapest?.p.compareAtPrice?.toFixed(2) ?? null,
      onSale: cheapest?.p.onSale ?? false,
      inStock: variants.some(inStock),
      isFeatured: p.isFeatured,
      badges: p.badges,
      fulfilmentMode: p.fulfilmentMode,
    };
  }

  /** Public cards for these ids, in the order given; unpublished ones drop out. */
  async cardsFor(ids: string[], locale: Locale) {
    if (!ids.length) return [];
    const byId = new Map((await this.repo.cards(ids)).map((c) => [c.id, c]));
    return ids.flatMap((id) =>
      byId.has(id) ? [this.card(byId.get(id)!, locale)] : [],
    );
  }

  private readonly together = new TtlCache<string[]>(
    TOGETHER_CACHE_MS,
    TOGETHER_CACHE_MAX,
  );

  /** "Often bought together" for a product page (M-72, D-104); empty when there is too little to say. */
  async boughtTogether(slug: string, locale: Locale, now = new Date()) {
    const [found] = await this.repo.idsBySlugs([slug.toLowerCase()]);
    if (!found) throw new NotFoundException('Product not found');
    let ids = this.together.get(found.id);
    if (!ids) {
      ids = await this.repo.boughtTogether(
        found.id,
        new Date(now.getTime() - TOGETHER_WINDOW_DAYS * 86_400_000),
        MIN_CUSTOMERS,
        TOGETHER_LIMIT,
      );
      this.together.set(found.id, ids);
    }
    return this.cardsFor(ids, locale);
  }

  /** Recently viewed: the browser keeps the slugs, prices always come from here. */
  async cardsBySlugs(raw: string, locale: Locale) {
    const slugs = [
      ...new Set(
        raw
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter((s) => /^[a-z0-9-]{1,120}$/.test(s)),
      ),
    ].slice(0, 12);
    if (!slugs.length) return [];
    const found = await this.repo.idsBySlugs(slugs);
    const id = new Map(found.map((f) => [f.slug, f.id]));
    return this.cardsFor(
      slugs.flatMap((s) => (id.has(s) ? [id.get(s)!] : [])),
      locale,
    );
  }

  /** Where-clause for the public listing (everything except search ids). */
  private async listWhere(
    q: PublicProductQueryDto,
    filters: Record<string, string[]>,
  ): Promise<Prisma.ProductWhereInput | null> {
    const and: Prisma.ProductWhereInput[] = [
      { variants: { some: { status: ProductStatus.ACTIVE } } },
    ];
    if (q.category) {
      const ids = await this.categories.scopeIds(q.category);
      if (!ids) return null;
      and.push({ categoryId: { in: ids } });
    }
    if (q.collection) {
      const now = new Date();
      and.push({
        collections: {
          some: {
            collection: {
              slug: q.collection,
              isActive: true,
              AND: [
                { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
                { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
              ],
            },
          },
        },
      });
    }
    if (q.featured) and.push({ isFeatured: true });
    if (q.badge) and.push({ badges: { has: q.badge } });
    if (q.inStock)
      and.push({
        variants: {
          some: {
            status: ProductStatus.ACTIVE,
            OR: [{ stockQuantity: null }, { stockQuantity: { gt: 0 } }],
          },
        },
      });
    // The price a card shows ("from", campaigns included; D-60), not any list price.
    if (q.priceMin != null || q.priceMax != null)
      and.push({
        sortPrice: {
          ...(q.priceMin != null && { gte: q.priceMin }),
          ...(q.priceMax != null && { lte: q.priceMax }),
        },
      });

    const keys = Object.keys(filters);
    if (keys.length) {
      const bare = (k: string) =>
        k.startsWith(EXCLUDE_PREFIX) ? k.slice(EXCLUDE_PREFIX.length) : k;
      const known = new Map(
        (await this.repo.attributesByKeys([...new Set(keys.map(bare))])).map(
          (a) => [a.key, a.role],
        ),
      );
      for (const raw of keys) {
        const key = bare(raw);
        const role = known.get(key);
        if (!role) continue; // an unknown filter narrows nothing, it is ignored
        const values = filters[raw];
        if (raw !== key) {
          // "Free from" (D-102): only for allergen-like descriptive attributes.
          if (
            role === AttributeRole.DESCRIPTIVE &&
            FREE_FROM_ATTRIBUTES.has(key)
          )
            and.push(...freeFromWhere(key, values));
          continue;
        }
        if (role === AttributeRole.VARIANT_AXIS)
          and.push({
            variants: {
              some: {
                status: ProductStatus.ACTIVE,
                options: {
                  some: {
                    attribute: { key },
                    option: { value: { in: values } },
                  },
                },
              },
            },
          });
        else
          and.push({
            attributes: {
              some: { attribute: { key }, option: { value: { in: values } } },
            },
          });
      }
    }
    return { AND: and };
  }

  async list(
    q: PublicProductQueryDto,
    filters: Record<string, string[]>,
    locale: Locale,
  ) {
    const page = q.pageNumber ?? 1;
    const size = q.pageSize ?? 24;
    const empty = {
      data: [] as ReturnType<ProductService['card']>[],
      meta: { pageNumber: page, pageSize: size, totalPages: 1, totalCount: 0 },
    };
    const where = await this.listWhere(q, filters);
    if (!where) return empty;

    const term = q.q?.trim();
    let ranked: string[] | null = null;
    if (term && term.length >= 2) {
      ranked = await this.repo.searchIds(term);
      if (!ranked.length) {
        void this.repo
          .logSearch(term.toLowerCase().slice(0, 120), locale, 0)
          .catch(() => undefined);
        return empty;
      }
      (where.AND as Prisma.ProductWhereInput[]).push({ id: { in: ranked } });
    }

    // Every explicit order pages in SQL on stored keys (R-20, D-60); with a
    // search term and no order, the best matches come first (the matches are
    // capped by `searchIds`, so that order is sorted here).
    const sort: ListSort | undefined = q.sort
      ? LIST_SORTS.has(q.sort)
        ? q.sort
        : 'featured'
      : ranked
        ? undefined
        : 'featured';
    let ids: string[];
    let total: number;
    if (sort) {
      ({ ids, total } = await this.repo.pageIds(
        where,
        sort,
        locale,
        (page - 1) * size,
        size,
      ));
    } else {
      const rank = new Map((ranked ?? []).map((id, i) => [id, i]));
      const found = (await this.repo.matchingIds(where)).sort(
        (a, b) => (rank.get(a) ?? 0) - (rank.get(b) ?? 0),
      );
      total = found.length;
      ids = found.slice((page - 1) * size, page * size);
    }
    if (term && term.length >= 2)
      void this.repo
        .logSearch(term.toLowerCase().slice(0, 120), locale, total)
        .catch(() => undefined);
    return this.pageOf(ids, total, page, size, locale);
  }

  /** Cards for one page of ids, in that order. */
  private async pageOf(
    ids: string[],
    total: number,
    page: number,
    size: number,
    locale: Locale,
  ) {
    const cards = await this.repo.cards(ids);
    const byId = new Map(cards.map((c) => [c.id, c]));
    return {
      data: ids.flatMap((id) =>
        byId.has(id) ? [this.card(byId.get(id)!, locale)] : [],
      ),
      meta: {
        pageNumber: page,
        pageSize: size,
        totalPages: Math.max(1, Math.ceil(total / size)),
        totalCount: total,
      },
    };
  }

  async detail(slug: string, locale: Locale) {
    const p = await this.repo.detailBySlug(slug);
    if (!p || !p.variants.length)
      throw new NotFoundException('Product not found');
    const reachable = await this.categories.scopeIds(p.category.slug);
    if (!reachable) throw new NotFoundException('Product not found'); // its category is hidden
    const t = pickTranslation(p.translations, locale);
    const def = p.variants.find((v) => v.isDefault) ?? p.variants[0];
    const base = this.card({ ...p, variants: p.variants }, locale);

    const attrs = new Map<
      string,
      {
        key: string;
        name: string;
        unit: string | null;
        kind: AttributeKind;
        values: string[];
      }
    >();
    for (const v of p.attributes) {
      const a = attrs.get(v.attributeId) ?? {
        key: v.attribute.key,
        name:
          locale === Locale.bn && v.attribute.nameBn
            ? v.attribute.nameBn
            : v.attribute.name,
        unit: v.attribute.unit,
        kind: v.attribute.kind,
        values: [],
      };
      if (v.option)
        a.values.push(
          locale === Locale.bn && v.option.labelBn
            ? v.option.labelBn
            : v.option.label,
        );
      else if (v.valueNumber) a.values.push(v.valueNumber.toString());
      else if (v.valueText) a.values.push(v.valueText);
      else if (v.valueBool !== null) a.values.push(v.valueBool ? 'yes' : 'no');
      attrs.set(v.attributeId, a);
    }

    return {
      ...base,
      description: t?.description ?? null,
      storageInstructions: t?.storageInstructions ?? null,
      shelfLifeDays: p.shelfLifeDays,
      leadTimeHours: p.leadTimeHours,
      noindex: p.noindex,
      rating: {
        average: p.ratingAverage?.toFixed(2) ?? null,
        count: p.ratingCount,
      },
      metaTitle: t?.metaTitle ?? t?.name ?? null,
      metaDescription: t?.metaDescription ?? t?.shortDescription ?? null,
      defaultVariantId: def.id,
      variants: p.variants.map((v) => {
        const priced = this.pricing.priceVariant(v, p.id);
        return {
          id: v.id,
          sku: v.sku,
          price: priced.price.toFixed(2),
          compareAtPrice: priced.compareAtPrice?.toFixed(2) ?? null,
          onSale: priced.onSale,
          // When a campaign set the price: the moment it goes back.
          saleEndsAt: priced.campaign?.endsAt ?? null,
          inStock: inStock(v),
          lowStock:
            v.stockQuantity !== null &&
            v.stockQuantity > 0 &&
            v.stockQuantity <= v.lowStockThreshold,
          weightGrams: v.weightGrams,
          isDefault: v.isDefault,
          options: v.options.map((o) => ({
            attribute: {
              key: o.attribute.key,
              name:
                locale === Locale.bn && o.attribute.nameBn
                  ? o.attribute.nameBn
                  : o.attribute.name,
            },
            value: o.option.value,
            label:
              locale === Locale.bn && o.option.labelBn
                ? o.option.labelBn
                : o.option.label,
          })),
        };
      }),
      images: p.images.map((i) => ({
        url: i.url,
        alt: (locale === Locale.bn ? i.altBn : i.altEn) ?? t?.name ?? p.slug,
        variantId: i.variantId,
      })),
      attributes: [...attrs.values()],
      breadcrumb: (await this.categories.bySlug(p.category.slug, locale))
        .breadcrumb,
    };
  }

  async facets(q: PublicProductQueryDto, locale: Locale) {
    const where = await this.listWhere(
      { ...q, priceMin: undefined, priceMax: undefined },
      {},
    );
    if (!where) return { total: 0, price: null, attributes: [] };
    if (q.q?.trim() && q.q.trim().length >= 2) {
      const ids = await this.repo.searchIds(q.q.trim());
      (where.AND as Prisma.ProductWhereInput[]).push({ id: { in: ids } });
    }
    const ids = await this.repo.matchingIds(where);
    if (!ids.length) return { total: 0, price: null, attributes: [] };
    const [counts, range, typeIds, declaredRows] = await Promise.all([
      this.repo.facetCounts(ids),
      this.repo.priceRange(ids),
      this.repo.typesOf(ids),
      this.repo.declaredCounts(ids),
    ]);
    const declared = new Map(declaredRows.map((d) => [d.attributeId, d.n]));
    const filterable = await this.repo.filterableAttributes(typeIds);
    const n = new Map(
      [...counts.descriptive, ...counts.axes].map((c) => [
        `${c.attributeId}:${c.optionId}`,
        c.n,
      ]),
    );
    const seen = new Set<string>();
    const attributes = filterable.flatMap((f) => {
      if (seen.has(f.attributeId) || f.attribute.kind !== AttributeKind.SELECT)
        return [];
      seen.add(f.attributeId);
      // "Free from" (D-102): each option counts what is left without it.
      const exclude = FREE_FROM_ATTRIBUTES.has(f.attribute.key);
      const has = declared.get(f.attributeId) ?? 0;
      const options = f.attribute.options
        .filter((o) => !exclude || o.value !== NONE_OPTION)
        .map((o) => {
          const containing = n.get(`${f.attributeId}:${o.id}`) ?? 0;
          return {
            value: o.value,
            label: locale === Locale.bn && o.labelBn ? o.labelBn : o.label,
            count: exclude ? freeFromCount(has, containing) : containing,
            inUse: containing > 0,
          };
        })
        .filter((o) => o.inUse) // only options in use
        .map(({ inUse: _inUse, ...o }) => o);
      return options.length
        ? [
            {
              key: f.attribute.key,
              mode: exclude ? ('exclude' as const) : ('include' as const),
              name:
                locale === Locale.bn && f.attribute.nameBn
                  ? f.attribute.nameBn
                  : f.attribute.name,
              options,
            },
          ]
        : [];
    });
    return {
      total: ids.length,
      price: {
        min: range._min.price?.toFixed(2) ?? null,
        max: range._max.price?.toFixed(2) ?? null,
      },
      attributes,
    };
  }

  // ---- search helpers ---------------------------------------------------

  async suggest(term: string, locale: Locale) {
    const t = term.trim();
    if (t.length < 2) return [];
    const ids = (await this.repo.searchIds(t, 8)).slice(0, 6);
    const cards = await this.repo.cards(ids);
    const by = new Map(cards.map((c) => [c.id, c]));
    return ids.flatMap((id) =>
      by.has(id) ? [this.card(by.get(id)!, locale)] : [],
    );
  }

  popular(days = 30) {
    return this.repo.popular(new Date(Date.now() - days * 86_400_000), 8);
  }

  async click(query: string, productId: string) {
    await this.repo.logClick(
      query.trim().toLowerCase().slice(0, 120),
      productId,
    );
  }

  /**
   * Published products, reachable categories and live collections. A product
   * or category under a hidden category answers 404 on the storefront, so it
   * is not listed either.
   */
  async sitemap() {
    const [{ products, categories, collections }, reachable] =
      await Promise.all([this.repo.sitemap(), this.categories.reachableIds()]);
    const visible = (categoryId: string) => reachable.has(categoryId);
    return {
      products: products
        .filter((p) => visible(p.categoryId))
        .map((p) => ({
          slug: p.slug,
          updatedAt: p.updatedAt,
          images: p.images.map((i) => i.url),
        })),
      categories: categories
        .filter((c) => visible(c.id))
        .map((c) => ({ slug: c.slug, updatedAt: c.updatedAt })),
      collections: collections
        .filter((c) => isLive(c))
        .map((c) => ({ slug: c.slug, updatedAt: c.updatedAt })),
    };
  }

  /**
   * The shopping feed (Google Merchant Center, Meta catalogue): one entry per
   * live variant, priced now by `PricingService`, exactly as the product page
   * shows it. Products under a hidden category are left out, like the sitemap.
   */
  async feed() {
    const [rows, reachable] = await Promise.all([
      this.repo.feed(),
      this.categories.reachableIds(),
    ]);
    const now = new Date();
    return {
      generatedAt: now.toISOString(),
      products: rows
        .filter((p) => reachable.has(p.categoryId) && p.variants.length)
        .map((p) => {
          const t = pickTranslation(p.translations, Locale.en);
          return {
            id: p.id,
            slug: p.slug,
            name: t?.name ?? p.slug,
            description: t?.description ?? t?.shortDescription ?? null,
            category:
              pickTranslation(p.category.translations, Locale.en)?.name ??
              p.category.slug,
            fulfilmentMode: p.fulfilmentMode,
            shelfLifeDays: p.shelfLifeDays,
            leadTimeHours: p.leadTimeHours,
            updatedAt: p.updatedAt,
            images: p.images.map((i) => ({
              url: i.url,
              variantId: i.variantId,
            })),
            variants: p.variants.map((v) => {
              const priced = this.pricing.priceVariant(v, p.id, now);
              return {
                id: v.id,
                sku: v.sku,
                label: v.options.map((o) => o.option.label).join(' / '),
                price: priced.price.toFixed(2),
                compareAtPrice: priced.compareAtPrice?.toFixed(2) ?? null,
                onSale: priced.onSale,
                saleEndsAt: priced.campaign?.endsAt ?? null,
                inStock: inStock(v),
                weightGrams: v.weightGrams,
              };
            }),
          };
        }),
    };
  }

  zeroResults(days = 30) {
    return this.repo.zeroResults(new Date(Date.now() - days * 86_400_000), 50);
  }
}

/**
 * The ORDER BY for the console's product list. "name" sorts by the slug: the
 * name lives in per-locale translations, which SQL cannot sort a product by
 * here, and the slug is made from the English name. The id breaks ties.
 */
export function productOrderBy(
  sort: AdminProductSort | undefined,
): Prisma.ProductOrderByWithRelationInput[] {
  switch (sort) {
    case 'oldest':
      return [{ createdAt: 'asc' }, { id: 'asc' }];
    case 'updated':
      return [{ updatedAt: 'desc' }, { id: 'asc' }];
    case 'name':
      return [{ slug: 'asc' }, { id: 'asc' }];
    default:
      return [{ createdAt: 'desc' }, { id: 'asc' }];
  }
}
