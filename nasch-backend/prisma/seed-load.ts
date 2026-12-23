/**
 * LOAD-TEST catalogue (M-47). Fills a dedicated local database with a
 * catalogue of a chosen size, so a load test measures a shop of realistic
 * size instead of whatever an e2e database has collected.
 *
 *   LOAD_PRODUCTS=300 npm run seed:load
 *
 * Refuses anything but a local database whose name ends in `_load`, and any
 * production NODE_ENV. Run `migrate deploy`, `db:seed` and `seed:dev` first
 * (reference data, categories and types). Idempotent: products whose slug
 * exists are left alone. Also makes one product with a million in stock for
 * the checkout flow (`load-checkout`) and a default delivery rate if none.
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { FulfilmentMode, Locale, PrismaClient, ProductStatus } from '../src/generated/prisma';
import { assertLocalDatabase } from '../src/common/qa-guard';

const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
assertLocalDatabase(url, process.env.QA_ALLOW_DB_HOST);
if (process.env.NODE_ENV === 'production') throw new Error('seed:load refuses to run in production');
if (!/_load$/.test(new URL(url!).pathname.slice(1)))
  throw new Error('seed:load only writes to a database whose name ends in _load');
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url! }) });

const COUNT = Number(process.env.LOAD_PRODUCTS ?? 300);
const WORDS = ['Dark', 'Milk', 'Hazelnut', 'Caramel', 'Pistachio', 'Almond', 'Orange', 'Mint', 'Coffee', 'Vanilla', 'Rose', 'Saffron'];
const KINDS = ['Bar', 'Truffle', 'Box', 'Bites', 'Cookies', 'Cake', 'Tart', 'Sweets'];

async function main() {
  const categories = await prisma.category.findMany({ where: { isActive: true }, select: { id: true } });
  const type = await prisma.productType.findFirstOrThrow({ where: { name: 'Chocolate' } });
  if (!categories.length) throw new Error('No categories: run db:seed first');

  let created = 0;
  for (let i = 0; i < COUNT; i++) {
    const slug = `load-${String(i).padStart(4, '0')}`;
    if (await prisma.product.findUnique({ where: { slug } })) continue;
    const name = `${WORDS[i % WORDS.length]} ${KINDS[Math.floor(i / WORDS.length) % KINDS.length]} ${i}`;
    const price = 200 + ((i * 37) % 30) * 50;
    await prisma.product.create({
      data: {
        slug,
        categoryId: categories[i % categories.length].id,
        productTypeId: type.id,
        status: ProductStatus.ACTIVE,
        fulfilmentMode: FulfilmentMode.STOCKED,
        isFeatured: i % 15 === 0,
        publishedAt: new Date(Date.now() - i * 3_600_000),
        translations: {
          create: [
            { locale: Locale.en, name, shortDescription: 'Load-test product.' },
            { locale: Locale.bn, name: `লোড ${name}`, shortDescription: 'লোড টেস্ট পণ্য।' },
          ],
        },
        variants: {
          create: [
            { sku: `${slug}-S`.toUpperCase(), price, stockQuantity: 50, isDefault: true },
            { sku: `${slug}-L`.toUpperCase(), price: price * 2 - 50, stockQuantity: 20 },
          ],
        },
      },
    });
    created++;
  }

  if (!(await prisma.product.findUnique({ where: { slug: 'load-checkout' } }))) {
    await prisma.product.create({
      data: {
        slug: 'load-checkout',
        categoryId: categories[0].id,
        productTypeId: type.id,
        status: ProductStatus.ACTIVE,
        fulfilmentMode: FulfilmentMode.STOCKED,
        publishedAt: new Date(),
        translations: { create: [{ locale: Locale.en, name: 'Load Checkout Bar' }] },
        variants: { create: { sku: 'LOAD-CHECKOUT', price: 300, stockQuantity: 1_000_000, isDefault: true } },
      },
    });
  }
  if (!(await prisma.shippingRate.findFirst({ where: { scope: 'DEFAULT' } })))
    await prisma.shippingRate.create({ data: { scope: 'DEFAULT', fee: 100, extraPerKg: 50, freeOverSubtotal: 5000 } });

  const variant = await prisma.productVariant.findFirstOrThrow({ where: { sku: 'LOAD-CHECKOUT' } });
  const total = await prisma.product.count({ where: { status: ProductStatus.ACTIVE } });
  console.log(`seed:load: ${created} product(s) created; ${total} active in all. Checkout variant: ${variant.id}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
