/**
 * DEVELOPMENT catalogue only. Refuses anything but a local database and any
 * production NODE_ENV (the same guard the QA scripts use). Idempotent: a
 * product whose slug exists is left alone. Products have no images — the
 * storefront shows its neutral placeholder — and stock is invented.
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, ProductStatus, FulfilmentMode, Locale } from '../src/generated/prisma';
import { assertLocalDatabase } from '../src/common/qa-guard';

const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
assertLocalDatabase(url, process.env.QA_ALLOW_DB_HOST);
if (process.env.NODE_ENV === 'production') throw new Error('seed:dev refuses to run in production');
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url! }) });

interface P {
  slug: string; category: string; type: string; en: string; bn: string; short: string; shortBn: string;
  featured?: boolean; made?: boolean; lead?: number; shelf?: number;
  axis: string; variants: [opt: string, price: number, stock: number, compare?: number][];
  values: Record<string, string | string[]>;
}

const PRODUCTS: P[] = [
  { slug: 'velvet-dark-70', category: 'chocolates', type: 'Chocolate', en: 'Velvet Dark 70%', bn: 'ভেলভেট ডার্ক ৭০%', short: 'Smooth single-origin dark chocolate.', shortBn: 'মসৃণ সিঙ্গেল-অরিজিন ডার্ক চকলেট।', featured: true, shelf: 240, axis: 'weight', variants: [['50g', 280, 40], ['100g', 480, 30, 540], ['200g', 880, 12]], values: { cocoa_percent: '70', flavour: ['dark'], dietary: ['vegetarian'], allergens: ['milk'] } },
  { slug: 'milk-hazelnut-bar', category: 'chocolates', type: 'Chocolate', en: 'Milk Hazelnut Bar', bn: 'মিল্ক হ্যাজেলনাট বার', short: 'Creamy milk chocolate with roasted hazelnuts.', shortBn: 'ভাজা হ্যাজেলনাটসহ ক্রিমি মিল্ক চকলেট।', shelf: 180, axis: 'weight', variants: [['80g', 360, 25], ['200g', 820, 0]], values: { cocoa_percent: '38', flavour: ['milk', 'hazelnut'], dietary: ['vegetarian'], allergens: ['milk', 'nuts'] } },
  { slug: 'salted-caramel-white', category: 'chocolates', type: 'Chocolate', en: 'Salted Caramel White', bn: 'সল্টেড ক্যারামেল হোয়াইট', short: 'White chocolate, caramel and a pinch of sea salt.', shortBn: 'হোয়াইট চকলেট, ক্যারামেল ও সামান্য সি সল্ট।', axis: 'weight', variants: [['100g', 420, 18]], values: { cocoa_percent: '28', flavour: ['white', 'caramel', 'sea_salt'], allergens: ['milk'] } },
  { slug: 'assorted-pralines', category: 'pralines', type: 'Praline', en: 'Assorted Pralines', bn: 'অ্যাসর্টেড প্রালিন', short: 'Hand-filled pralines in a keepsake box.', shortBn: 'স্মারক বাক্সে হাতে ভরা প্রালিন।', featured: true, shelf: 60, axis: 'pieces', variants: [['6', 520, 20], ['12', 980, 14, 1100], ['24', 1850, 6]], values: { flavour: ['hazelnut', 'coffee', 'caramel', 'pistachio'], dietary: ['vegetarian'], allergens: ['milk', 'nuts'] } },
  { slug: 'pistachio-praline', category: 'pralines', type: 'Praline', en: 'Pistachio Praline', bn: 'পেস্তা প্রালিন', short: 'Pistachio gianduja in a dark shell.', shortBn: 'ডার্ক খোলসে পেস্তা জিয়ান্দুজা।', shelf: 60, axis: 'pieces', variants: [['6', 580, 16], ['12', 1100, 8]], values: { flavour: ['pistachio', 'dark'], allergens: ['milk', 'nuts'] } },
  { slug: 'chocolate-chunk-cookies', category: 'cookies', type: 'Cookie', en: 'Chocolate Chunk Cookies', bn: 'চকলেট চাঙ্ক কুকিজ', short: 'Crisp edges, soft middle, big chocolate chunks.', shortBn: 'মচমচে কিনারা, নরম ভেতর, বড় চকলেট টুকরা।', featured: true, shelf: 14, axis: 'weight', variants: [['250g', 380, 30], ['500g', 720, 20]], values: { flavour: ['dark', 'vanilla'], dietary: ['vegetarian'], allergens: ['gluten', 'egg', 'milk'] } },
  { slug: 'oat-almond-cookies', category: 'cookies', type: 'Cookie', en: 'Oat & Almond Cookies', bn: 'ওট ও বাদাম কুকিজ', short: 'Wholesome oats with toasted almonds.', shortBn: 'ভাজা বাদামসহ ওটসের কুকিজ।', shelf: 14, axis: 'weight', variants: [['250g', 360, 22]], values: { flavour: ['almond'], dietary: ['vegetarian', 'eggless'], allergens: ['gluten', 'nuts'] } },
  { slug: 'chocolate-truffle-cake', category: 'cakes', type: 'Cake', en: 'Chocolate Truffle Cake', bn: 'চকলেট ট্রাফল কেক', short: 'Dense chocolate sponge, ganache and truffle.', shortBn: 'ঘন চকলেট স্পঞ্জ, গানাশ ও ট্রাফল।', featured: true, made: true, lead: 24, shelf: 3, axis: 'cake_size', variants: [['0.5kg', 1100, 0], ['1kg', 2100, 0], ['2kg', 4000, 0]], values: { flavour: ['dark'], dietary: ['vegetarian'], allergens: ['gluten', 'egg', 'milk'], occasion: ['birthday', 'anniversary'] } },
  { slug: 'red-velvet-cake', category: 'cakes', type: 'Cake', en: 'Red Velvet Cake', bn: 'রেড ভেলভেট কেক', short: 'Cream-cheese frosting over red velvet layers.', shortBn: 'রেড ভেলভেট স্তরে ক্রিম-চিজ ফ্রস্টিং।', made: true, lead: 24, shelf: 3, axis: 'cake_size', variants: [['0.5kg', 1200, 0], ['1kg', 2300, 0]], values: { flavour: ['vanilla'], allergens: ['gluten', 'egg', 'milk'], occasion: ['birthday', 'wedding'] } },
  { slug: 'almond-croissant', category: 'pastries', type: 'Pastry', en: 'Almond Croissant', bn: 'অ্যালমন্ড ক্রোসঁ', short: 'Buttery croissant filled with almond cream.', shortBn: 'বাদাম ক্রিমে ভরা বাটারি ক্রোসঁ।', shelf: 2, axis: 'pieces', variants: [['1' as never, 0, 0]], values: {} },
  { slug: 'rasmalai-box', category: 'traditional-sweets', type: 'Traditional sweet', en: 'Rasmalai', bn: 'রসমালাই', short: 'Soft chhena discs in saffron milk.', shortBn: 'জাফরান দুধে নরম ছানার চাকতি।', shelf: 4, axis: 'weight', variants: [['500g', 650, 15], ['1kg', 1250, 10]], values: { dietary: ['vegetarian'], allergens: ['milk'], occasion: ['eid', 'puja'] } },
  { slug: 'eid-celebration-box', category: 'gift-boxes', type: 'Gift box', en: 'Eid Celebration Box', bn: 'ঈদ সেলিব্রেশন বক্স', short: 'Pralines, cookies and sweets in one gift box.', shortBn: 'এক বাক্সে প্রালিন, কুকিজ ও মিষ্টি।', featured: true, shelf: 30, axis: 'pieces', variants: [['12', 1800, 10], ['24', 3400, 5, 3700]], values: { occasion: ['eid', 'gifting'], dietary: ['vegetarian'], allergens: ['milk', 'nuts', 'gluten'] } },
];
// the pastry above uses 'pieces' axis option '4' (smallest real option)
PRODUCTS[9].variants = [['4', 420, 24], ['6', 600, 12]];
PRODUCTS[9].values = { flavour: ['almond'], dietary: ['vegetarian'], allergens: ['gluten', 'nuts', 'egg', 'milk'] };

async function main() {
  let created = 0;
  for (const p of PRODUCTS) {
    if (await prisma.product.findUnique({ where: { slug: p.slug } })) continue;
    const category = await prisma.category.findUniqueOrThrow({ where: { slug: p.category } });
    const type = await prisma.productType.findUniqueOrThrow({ where: { name: p.type } });
    const attr = async (key: string) =>
      prisma.attribute.findUniqueOrThrow({ where: { key }, include: { options: true } });
    const axis = await attr(p.axis);

    const values: { attributeId: string; optionId?: string; valueNumber?: string }[] = [];
    for (const [key, v] of Object.entries(p.values)) {
      const a = await attr(key);
      if (typeof v === 'string') values.push({ attributeId: a.id, valueNumber: v });
      else for (const value of v) values.push({ attributeId: a.id, optionId: a.options.find((o) => o.value === value)!.id });
    }

    await prisma.product.create({
      data: {
        slug: p.slug,
        categoryId: category.id,
        productTypeId: type.id,
        status: ProductStatus.ACTIVE,
        fulfilmentMode: p.made ? FulfilmentMode.MADE_TO_ORDER : FulfilmentMode.STOCKED,
        leadTimeHours: p.lead ?? 0,
        shelfLifeDays: p.shelf ?? null,
        isFeatured: !!p.featured,
        publishedAt: new Date(),
        translations: {
          create: [
            { locale: Locale.en, name: p.en, shortDescription: p.short, description: `${p.short} Made in small batches by NASCH.`, storageInstructions: 'Store in a cool, dry place away from sunlight.' },
            { locale: Locale.bn, name: p.bn, shortDescription: p.shortBn, description: `${p.shortBn} NASCH-এর ছোট ব্যাচে তৈরি।`, storageInstructions: 'ঠান্ডা, শুকনো স্থানে সূর্যের আলো থেকে দূরে রাখুন।' },
          ],
        },
        variants: {
          create: p.variants.map(([opt, price, stock, compare], i) => ({
            sku: `${p.slug.toUpperCase().replace(/-/g, '').slice(0, 8)}-${opt.replace(/\W/g, '')}`,
            price,
            compareAtPrice: compare ?? null,
            costPrice: Math.round(price * 0.45),
            stockQuantity: p.made ? null : stock,
            isDefault: i === 0,
            sortOrder: i,
            weightGrams: 0,
            options: { create: [{ attributeId: axis.id, optionId: axis.options.find((o) => o.value === opt)!.id }] },
          })),
        },
        attributes: { create: values },
      },
    });
    created += 1;
  }
  // Development delivery rates and a coupon (real rates are the owner's to set).
  if (!(await prisma.shippingRate.count())) {
    await prisma.shippingRate.create({ data: { scope: 'DEFAULT', fee: 120, extraPerKg: 30, freeOverSubtotal: 3000 } });
    console.log('seed:dev: default shipping rate created');
  }
  await prisma.coupon.upsert({
    where: { code: 'WELCOME10' },
    update: {},
    create: { code: 'WELCOME10', type: 'PERCENT', value: 10, maxDiscount: 200, minSubtotal: 500, perCustomerLimit: 1 },
  });
  console.log(`seed:dev: ${created} products created (${PRODUCTS.length - created} already existed)`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
