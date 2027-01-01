import { Injectable } from '@nestjs/common';
import {
  AttributeRole,
  Locale,
  Prisma,
  ProductBadge,
  ProductStatus,
} from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

/** Everything the admin editor and the storefront detail page need. */
export const productDetailInclude = {
  translations: true,
  category: { include: { translations: true } },
  productType: true,
  variants: {
    orderBy: { sortOrder: 'asc' },
    include: {
      options: { include: { attribute: true, option: true } },
    },
  },
  images: { orderBy: { sortOrder: 'asc' } },
  attributes: { include: { attribute: true, option: true } },
  collections: { include: { collection: { include: { translations: true } } } },
} satisfies Prisma.ProductInclude;

export const productCardInclude = {
  translations: true,
  category: { include: { translations: true } },
  variants: {
    where: { status: ProductStatus.ACTIVE },
    orderBy: { sortOrder: 'asc' },
  },
  images: { orderBy: { sortOrder: 'asc' } },
} satisfies Prisma.ProductInclude;

export type ProductDetail = Prisma.ProductGetPayload<{
  include: typeof productDetailInclude;
}>;
export type ProductCard = Prisma.ProductGetPayload<{
  include: typeof productCardInclude;
}>;

export interface SaveProductData {
  slug: string;
  categoryId: string;
  productTypeId: string;
  status: ProductStatus;
  fulfilmentMode: Prisma.ProductUncheckedCreateInput['fulfilmentMode'];
  leadTimeHours: number;
  shelfLifeDays: number | null;
  trackBatches: boolean;
  isFeatured: boolean;
  badges: ProductBadge[];
  publishedAt: Date | null;
  noindex: boolean;
}

export interface SaveVariantData {
  id?: string;
  sku: string;
  price: string;
  compareAtPrice: string | null;
  /** `undefined` leaves the stored cost alone (the editor may not see it). */
  costPrice?: string | null;
  stockQuantity: number | null;
  lowStockThreshold: number;
  weightGrams: number;
  isDefault: boolean;
  status: ProductStatus;
  sortOrder: number;
  options: { attributeId: string; optionId: string }[];
}

@Injectable()
export class ProductRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ---- admin ----------------------------------------------------------

  findDetail(id: string, withCosts: boolean) {
    return this.prisma.product.findUnique({
      where: { id },
      include: {
        ...productDetailInclude,
        variants: {
          ...productDetailInclude.variants,
          omit: { costPrice: !withCosts },
        },
      },
    });
  }

  slugTaken(slug: string, exceptId?: string) {
    return this.prisma.product
      .findUnique({ where: { slug }, select: { id: true } })
      .then((r) => !!r && r.id !== exceptId);
  }

  typeShape(productTypeId: string) {
    return this.prisma.productType.findUnique({
      where: { id: productTypeId },
      include: {
        attributes: {
          include: {
            attribute: {
              include: { options: { select: { id: true, value: true } } },
            },
          },
        },
      },
    });
  }

  category(id: string) {
    return this.prisma.category.findUnique({
      where: { id },
      select: { id: true },
    });
  }

  variantIdsOf(productId: string) {
    return this.prisma.productVariant.findMany({
      where: { productId },
      select: { id: true },
    });
  }

  /** One transaction: the product, its names, variants (+axes), images and attribute values. */
  save(
    id: string | null,
    data: SaveProductData,
    translations: Prisma.ProductTranslationCreateManyProductInput[],
    variants: SaveVariantData[],
    images: {
      url: string;
      altEn?: string;
      altBn?: string;
      variantSku?: string | null;
    }[],
    values: Prisma.ProductAttributeValueCreateManyProductInput[],
  ) {
    return this.prisma.$transaction(async (tx) => {
      const product = id
        ? await tx.product.update({ where: { id }, data })
        : await tx.product.create({ data });
      const productId = product.id;

      await tx.productTranslation.deleteMany({
        where: {
          productId,
          locale: { notIn: translations.map((t) => t.locale) },
        },
      });
      for (const t of translations)
        await tx.productTranslation.upsert({
          where: { productId_locale: { productId, locale: t.locale } },
          create: { ...t, productId },
          update: t,
        });

      // Variants. Clear the default flag first so the one-default index never trips mid-save.
      await tx.productVariant.updateMany({
        where: { productId },
        data: { isDefault: false },
      });
      const keep = variants.filter((v) => v.id).map((v) => v.id!);
      await tx.productVariant.deleteMany({
        where: { productId, id: { notIn: keep } },
      });

      const idBySku = new Map<string, string>();
      for (const v of variants) {
        const common = {
          sku: v.sku,
          price: v.price,
          compareAtPrice: v.compareAtPrice,
          stockQuantity: v.stockQuantity,
          lowStockThreshold: v.lowStockThreshold,
          weightGrams: v.weightGrams,
          isDefault: v.isDefault,
          status: v.status,
          sortOrder: v.sortOrder,
          ...(v.costPrice !== undefined && { costPrice: v.costPrice }),
        };
        const row = v.id
          ? await tx.productVariant.update({
              where: { id: v.id },
              data: common,
            })
          : await tx.productVariant.create({ data: { ...common, productId } });
        idBySku.set(v.sku.trim().toUpperCase(), row.id);
        await tx.variantOption.deleteMany({ where: { variantId: row.id } });
        if (v.options.length)
          await tx.variantOption.createMany({
            data: v.options.map((o) => ({ ...o, variantId: row.id })),
          });
      }

      await tx.productImage.deleteMany({ where: { productId } });
      if (images.length)
        await tx.productImage.createMany({
          data: images.map((img, i) => ({
            productId,
            url: img.url,
            altEn: img.altEn ?? null,
            altBn: img.altBn ?? null,
            sortOrder: i,
            variantId: img.variantSku
              ? (idBySku.get(img.variantSku.trim().toUpperCase()) ?? null)
              : null,
          })),
        });

      await tx.productAttributeValue.deleteMany({ where: { productId } });
      if (values.length)
        await tx.productAttributeValue.createMany({
          data: values.map((v) => ({ ...v, productId })),
        });
      return productId;
    });
  }

  setStatus(id: string, status: ProductStatus, publishedAt?: Date | null) {
    return this.prisma.product.update({
      where: { id },
      data: { status, ...(publishedAt !== undefined && { publishedAt }) },
    });
  }

  async adminList(args: {
    where: Prisma.ProductWhereInput;
    orderBy: Prisma.ProductOrderByWithRelationInput[];
    skip: number;
    take: number;
  }) {
    const [rows, total] = await Promise.all([
      this.prisma.product.findMany({
        where: args.where,
        orderBy: args.orderBy,
        skip: args.skip,
        take: args.take,
        include: {
          translations: true,
          category: { include: { translations: true } },
          variants: true,
          images: { orderBy: { sortOrder: 'asc' }, take: 1 },
        },
      }),
      this.prisma.product.count({ where: args.where }),
    ]);
    return { rows, total };
  }

  // ---- public ---------------------------------------------------------

  /** Ids of the ACTIVE products a filter selects (search results are capped). */
  async matchingIds(where: Prisma.ProductWhereInput) {
    const rows = await this.prisma.product.findMany({
      where: { ...where, status: ProductStatus.ACTIVE },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  /**
   * One page of ACTIVE product ids in the database's order, and how many match
   * (R-20, D-60): no listing loads the whole catalogue. Names and prices sort
   * on keys the database keeps (`sortName*`, `sortPrice`); `id` last, so equal
   * keys page the same way every time.
   */
  async pageIds(
    where: Prisma.ProductWhereInput,
    sort: 'featured' | 'newest' | 'name' | 'price_asc' | 'price_desc',
    locale: Locale,
    skip: number,
    take: number,
  ) {
    const scoped = { ...where, status: ProductStatus.ACTIVE };
    const newest: Prisma.ProductOrderByWithRelationInput[] = [
      { publishedAt: { sort: 'desc', nulls: 'last' } },
      { createdAt: 'desc' },
    ];
    const order: Record<typeof sort, Prisma.ProductOrderByWithRelationInput[]> =
      {
        featured: [{ isFeatured: 'desc' }, ...newest],
        newest,
        name: [
          locale === Locale.en
            ? { sortNameEn: { sort: 'asc', nulls: 'last' } }
            : { sortNameBn: { sort: 'asc', nulls: 'last' } },
        ],
        price_asc: [{ sortPrice: { sort: 'asc', nulls: 'last' } }],
        price_desc: [{ sortPrice: { sort: 'desc', nulls: 'last' } }],
      };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where: scoped,
        orderBy: [...order[sort], { id: 'asc' }],
        skip,
        take,
        select: { id: true },
      }),
      this.prisma.product.count({ where: scoped }),
    ]);
    return { ids: rows.map((r) => r.id), total };
  }

  cards(ids: string[]) {
    return this.prisma.product.findMany({
      where: { id: { in: ids }, status: ProductStatus.ACTIVE },
      include: productCardInclude,
    });
  }

  /**
   * Products sharing orders with this one since `since` (D-104): live, in a
   * live category, buyable now, and bought with it by `minCustomers`
   * different phones. Most shared first.
   */
  async boughtTogether(
    productId: string,
    since: Date,
    minCustomers: number,
    limit: number,
  ): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
      SELECT b."productId" AS id
      FROM order_items a
      JOIN order_items b ON b."orderId" = a."orderId" AND b."productId" <> a."productId"
      JOIN orders o ON o.id = a."orderId"
      JOIN products p ON p.id = b."productId"
      JOIN categories c ON c.id = p."categoryId"
      WHERE a."productId" = ${productId}
        AND o."placedAt" >= ${since}
        AND o.status NOT IN ('CANCELLED', 'REJECTED')
        AND p.status = 'ACTIVE'
        AND c."isActive"
        AND EXISTS (
          SELECT 1 FROM product_variants v
          WHERE v."productId" = p.id AND v.status = 'ACTIVE'
            AND (v."stockQuantity" IS NULL OR v."stockQuantity" > 0))
      GROUP BY b."productId"
      HAVING COUNT(DISTINCT o."customerPhone") >= ${minCustomers}
      ORDER BY COUNT(DISTINCT o."customerPhone") DESC,
               COUNT(DISTINCT o.id) DESC, b."productId"
      LIMIT ${limit}`);
    return rows.map((r) => r.id);
  }

  idsBySlugs(slugs: string[]) {
    return this.prisma.product.findMany({
      where: { slug: { in: slugs }, status: ProductStatus.ACTIVE },
      select: { id: true, slug: true },
    });
  }

  detailBySlug(slug: string) {
    return this.prisma.product.findFirst({
      where: { slug, status: ProductStatus.ACTIVE },
      include: {
        ...productDetailInclude,
        variants: {
          ...productDetailInclude.variants,
          where: { status: ProductStatus.ACTIVE },
        },
      },
    });
  }

  attributesByKeys(keys: string[]) {
    return this.prisma.attribute.findMany({
      where: { key: { in: keys } },
      select: { key: true, role: true },
    });
  }

  /**
   * Ranked ids for a search. Precision first: when anything contains the term
   * (name, SKU, description) only those are returned; only when nothing does
   * does fuzzy trigram similarity (typos) fill in.
   */
  async searchIds(q: string, limit = 500): Promise<string[]> {
    const esc = q.replace(/[\\%_]/g, (c) => `\\${c}`);
    const like = `%${esc}%`;
    const prefix = `${esc}%`;
    const rows = await this.prisma.$queryRaw<
      { id: string; score: number }[]
    >(Prisma.sql`
      SELECT p.id,
        GREATEST(
          COALESCE(MAX(CASE
            WHEN lower(t.name) = lower(${q}) THEN 5
            WHEN lower(t.name) LIKE lower(${prefix}) THEN 4
            WHEN lower(t.name) LIKE lower(${like}) THEN 3
            ELSE 0 END), 0),
          COALESCE(MAX(CASE WHEN upper(v.sku) LIKE upper(${like}) THEN 3 ELSE 0 END), 0),
          COALESCE(MAX(CASE WHEN lower(coalesce(t."shortDescription",'')) LIKE lower(${like})
                             OR lower(coalesce(t.description,'')) LIKE lower(${like}) THEN 1 ELSE 0 END), 0),
          COALESCE(MAX(similarity(lower(t.name), lower(${q}))), 0)
        )::float AS score
      FROM products p
      JOIN product_translations t ON t."productId" = p.id
      LEFT JOIN product_variants v ON v."productId" = p.id
      WHERE p.status = 'ACTIVE'
      GROUP BY p.id
      HAVING GREATEST(
          COALESCE(MAX(CASE WHEN lower(t.name) LIKE lower(${like}) THEN 3 ELSE 0 END), 0),
          COALESCE(MAX(CASE WHEN upper(v.sku) LIKE upper(${like}) THEN 3 ELSE 0 END), 0),
          COALESCE(MAX(CASE WHEN lower(coalesce(t."shortDescription",'')) LIKE lower(${like})
                             OR lower(coalesce(t.description,'')) LIKE lower(${like}) THEN 1 ELSE 0 END), 0),
          COALESCE(MAX(similarity(lower(t.name), lower(${q}))), 0) * 10
        ) >= 3
         OR MAX(similarity(lower(t.name), lower(${q}))) >= 0.3
         OR MAX(CASE WHEN lower(coalesce(t."shortDescription",'')) LIKE lower(${like})
                       OR lower(coalesce(t.description,'')) LIKE lower(${like}) THEN 1 ELSE 0 END) = 1
      ORDER BY score DESC, p.id
      LIMIT ${limit}
    `);
    // Scores >= 1 are real matches (name/SKU/description contains); < 1 is only similarity.
    const exact = rows.filter((r) => r.score >= 1);
    return (exact.length ? exact : rows).map((r) => r.id);
  }

  /*
   * The facet queries take the matching ids as ONE array parameter
   * (`= ANY($1::text[])`), never one bind parameter per id: Postgres refuses a
   * statement with more than 65,535 parameters, which an `IN (...)` list or a
   * Prisma `in` over a large catalogue would reach (R-20).
   */
  async facetCounts(productIds: string[]) {
    if (!productIds.length) return { descriptive: [], axes: [] };
    const [descriptive, axes] = await Promise.all([
      this.prisma.$queryRaw<
        { attributeId: string; optionId: string; n: number }[]
      >(Prisma.sql`
        SELECT "attributeId", "optionId", COUNT(DISTINCT "productId")::int AS n
        FROM product_attribute_values
        WHERE "productId" = ANY(${productIds}::text[]) AND "optionId" IS NOT NULL
        GROUP BY 1, 2`),
      this.prisma.$queryRaw<
        { attributeId: string; optionId: string; n: number }[]
      >(Prisma.sql`
        SELECT vo."attributeId", vo."optionId", COUNT(DISTINCT v."productId")::int AS n
        FROM variant_options vo JOIN product_variants v ON v.id = vo."variantId"
        WHERE v."productId" = ANY(${productIds}::text[]) AND v.status = 'ACTIVE'
        GROUP BY 1, 2`),
    ]);
    return { descriptive, axes };
  }

  /** Per attribute, how many of these products declare any value for it (D-102). */
  declaredCounts(productIds: string[]) {
    if (!productIds.length)
      return Promise.resolve([] as { attributeId: string; n: number }[]);
    return this.prisma.$queryRaw<{ attributeId: string; n: number }[]>(
      Prisma.sql`
        SELECT "attributeId", COUNT(DISTINCT "productId")::int AS n
        FROM product_attribute_values
        WHERE "productId" = ANY(${productIds}::text[])
        GROUP BY 1`,
    );
  }

  filterableAttributes(typeIds?: string[]) {
    return this.prisma.productTypeAttribute.findMany({
      where: {
        isFilterable: true,
        ...(typeIds && { productTypeId: { in: typeIds } }),
      },
      include: {
        attribute: { include: { options: { orderBy: { sortOrder: 'asc' } } } },
      },
    });
  }

  /** Lowest and highest price the cards show (`sortPrice`, D-60) — the price filter's own scale. */
  async priceRange(ids: string[]) {
    const [row] = await this.prisma.$queryRaw<
      { min: Prisma.Decimal | null; max: Prisma.Decimal | null }[]
    >(Prisma.sql`
      SELECT MIN("sortPrice") AS min, MAX("sortPrice") AS max
      FROM products WHERE id = ANY(${ids}::text[])`);
    return {
      _min: { price: row?.min ?? null },
      _max: { price: row?.max ?? null },
    };
  }

  async typesOf(ids: string[]) {
    const rows = await this.prisma.$queryRaw<{ productTypeId: string }[]>(
      Prisma.sql`
        SELECT DISTINCT "productTypeId" FROM products
        WHERE id = ANY(${ids}::text[])`,
    );
    return rows.map((r) => r.productTypeId);
  }

  logSearch(query: string, locale: Locale, resultCount: number) {
    return this.prisma.searchQuery.create({
      data: { query, locale, resultCount },
    });
  }
  logClick(query: string, productId: string) {
    return this.prisma.searchQuery.updateMany({
      where: {
        query,
        clickedProductId: null,
        createdAt: { gt: new Date(Date.now() - 3_600_000) },
      },
      data: { clickedProductId: productId },
    });
  }
  async popular(since: Date, limit: number) {
    const rows = await this.prisma.searchQuery.groupBy({
      by: ['query'],
      where: { createdAt: { gte: since }, resultCount: { gt: 0 } },
      _count: { _all: true },
      orderBy: { _count: { query: 'desc' } },
      take: limit,
    });
    return rows.map((r) => r.query);
  }
  /** Every public URL's slug and last change, for the sitemap. */
  async sitemap() {
    const [products, categories, collections] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where: {
          status: ProductStatus.ACTIVE,
          noindex: false,
          variants: { some: { status: ProductStatus.ACTIVE } },
        },
        select: {
          slug: true,
          updatedAt: true,
          categoryId: true,
          images: {
            select: { url: true },
            orderBy: { sortOrder: 'asc' },
            take: 10,
          },
        },
        orderBy: { updatedAt: 'desc' },
        take: 45_000,
      }),
      this.prisma.category.findMany({
        where: { isActive: true },
        select: { id: true, slug: true, updatedAt: true },
        take: 2_000,
      }),
      this.prisma.collection.findMany({
        where: { isActive: true, noindex: false },
        select: {
          slug: true,
          updatedAt: true,
          isActive: true,
          startsAt: true,
          endsAt: true,
        },
        take: 2_000,
      }),
    ]);
    return { products, categories, collections };
  }

  /**
   * Every published product with its live variants and photos, for the
   * shopping feeds (Google Merchant Center, Meta catalogue). Capped well
   * above a confectionery catalogue; Google takes one file up to 4 GB.
   */
  feed() {
    return this.prisma.product.findMany({
      where: {
        status: ProductStatus.ACTIVE,
        // Kept out of search engines means out of shopping search too (D-84).
        noindex: false,
        variants: { some: { status: ProductStatus.ACTIVE } },
      },
      include: {
        translations: true,
        category: { include: { translations: true } },
        variants: {
          where: { status: ProductStatus.ACTIVE },
          orderBy: { sortOrder: 'asc' },
          include: { options: { include: { option: true } } },
        },
        images: { orderBy: { sortOrder: 'asc' } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 10_000,
    });
  }

  async zeroResults(since: Date, limit: number) {
    const rows = await this.prisma.searchQuery.groupBy({
      by: ['query'],
      where: { createdAt: { gte: since }, resultCount: 0 },
      _count: { _all: true },
      _max: { createdAt: true },
      // Most searched first; among equals, the most recent.
      orderBy: [{ _count: { query: 'desc' } }, { _max: { createdAt: 'desc' } }],
      take: limit,
    });
    return rows.map((r) => ({
      query: r.query,
      searches: r._count._all,
      lastSearchedAt: r._max.createdAt,
    }));
  }
}

export { AttributeRole };
