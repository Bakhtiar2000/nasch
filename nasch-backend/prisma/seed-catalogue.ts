/**
 * The catalogue's *structure* — what NASCH sells (its seven families) and how
 * each is described. This is the brand, not fake stock: no products here.
 * Idempotent: re-running never overwrites an edit made in the console
 * (existing rows are left alone; only missing ones are added).
 */
import { AttributeKind as K, AttributeRole as R, Locale, type PrismaClient } from '../src/generated/prisma';

type Opt = [value: string, en: string, bn: string];

const axisWeight: Opt[] = [['50g', '50 g', '৫০ গ্রাম'], ['80g', '80 g', '৮০ গ্রাম'], ['100g', '100 g', '১০০ গ্রাম'], ['200g', '200 g', '২০০ গ্রাম'], ['250g', '250 g', '২৫০ গ্রাম'], ['500g', '500 g', '৫০০ গ্রাম'], ['1kg', '1 kg', '১ কেজি']];
const axisPieces: Opt[] = [['4', '4 pieces', '৪ পিস'], ['6', '6 pieces', '৬ পিস'], ['9', '9 pieces', '৯ পিস'], ['12', '12 pieces', '১২ পিস'], ['16', '16 pieces', '১৬ পিস'], ['24', '24 pieces', '২৪ পিস'], ['36', '36 pieces', '৩৬ পিস']];
const axisCake: Opt[] = [['0.5kg', '0.5 kg (1 lb)', '০.৫ কেজি (১ পাউন্ড)'], ['1kg', '1 kg (2 lb)', '১ কেজি (২ পাউন্ড)'], ['1.5kg', '1.5 kg (3 lb)', '১.৫ কেজি (৩ পাউন্ড)'], ['2kg', '2 kg (4 lb)', '২ কেজি (৪ পাউন্ড)'], ['3kg', '3 kg (6 lb)', '৩ কেজি (৬ পাউন্ড)']];

const ATTRIBUTES: {
  key: string; name: string; nameBn: string; kind: K; role: R; isMulti?: boolean; unit?: string; options?: Opt[];
}[] = [
  { key: 'weight', name: 'Weight', nameBn: 'ওজন', kind: K.SELECT, role: R.VARIANT_AXIS, options: axisWeight },
  { key: 'pieces', name: 'Pieces', nameBn: 'পিস', kind: K.SELECT, role: R.VARIANT_AXIS, options: axisPieces },
  { key: 'cake_size', name: 'Cake size', nameBn: 'কেকের আকার', kind: K.SELECT, role: R.VARIANT_AXIS, options: axisCake },
  { key: 'cocoa_percent', name: 'Cocoa', nameBn: 'কোকো', kind: K.NUMBER, role: R.DESCRIPTIVE, unit: '%' },
  {
    key: 'flavour', name: 'Flavour', nameBn: 'স্বাদ', kind: K.SELECT, role: R.DESCRIPTIVE, isMulti: true,
    options: [['dark', 'Dark chocolate', 'ডার্ক চকলেট'], ['milk', 'Milk chocolate', 'মিল্ক চকলেট'], ['white', 'White chocolate', 'হোয়াইট চকলেট'], ['hazelnut', 'Hazelnut', 'হ্যাজেলনাট'], ['almond', 'Almond', 'বাদাম'], ['pistachio', 'Pistachio', 'পেস্তা'], ['caramel', 'Caramel', 'ক্যারামেল'], ['coffee', 'Coffee', 'কফি'], ['vanilla', 'Vanilla', 'ভ্যানিলা'], ['strawberry', 'Strawberry', 'স্ট্রবেরি'], ['orange', 'Orange', 'কমলা'], ['coconut', 'Coconut', 'নারকেল'], ['sea_salt', 'Sea salt', 'সি সল্ট'], ['milk_sweet', 'Milk & cardamom', 'দুধ ও এলাচ']],
  },
  {
    key: 'dietary', name: 'Dietary', nameBn: 'খাদ্যাভ্যাস', kind: K.SELECT, role: R.DESCRIPTIVE, isMulti: true,
    options: [['vegetarian', 'Vegetarian', 'নিরামিষ'], ['eggless', 'Eggless', 'ডিমবিহীন'], ['sugar_free', 'Sugar free', 'চিনিমুক্ত'], ['vegan', 'Vegan', 'ভেগান'], ['gluten_free', 'Gluten free', 'গ্লুটেনমুক্ত']],
  },
  {
    key: 'allergens', name: 'Allergens', nameBn: 'অ্যালার্জেন', kind: K.SELECT, role: R.DESCRIPTIVE, isMulti: true,
    options: [['milk', 'Milk', 'দুধ'], ['nuts', 'Tree nuts', 'বাদাম'], ['peanut', 'Peanuts', 'চিনাবাদাম'], ['gluten', 'Gluten', 'গ্লুটেন'], ['egg', 'Egg', 'ডিম'], ['soy', 'Soy', 'সয়া'], ['none', 'None of these', 'এগুলোর কোনোটিই নয়']],
  },
  {
    key: 'occasion', name: 'Occasion', nameBn: 'উপলক্ষ', kind: K.SELECT, role: R.DESCRIPTIVE, isMulti: true,
    options: [['birthday', 'Birthday', 'জন্মদিন'], ['wedding', 'Wedding', 'বিয়ে'], ['anniversary', 'Anniversary', 'বার্ষিকী'], ['eid', 'Eid', 'ঈদ'], ['puja', 'Puja', 'পূজা'], ['corporate', 'Corporate', 'কর্পোরেট'], ['gifting', 'Gifting', 'উপহার']],
  },
];

// type → [axis, ...descriptive in display order]; (!) marks required
const TYPES: { name: string; nameBn: string; attrs: string[] }[] = [
  { name: 'Chocolate', nameBn: 'চকলেট', attrs: ['weight!', 'cocoa_percent', 'flavour', 'dietary', 'allergens!'] },
  { name: 'Praline', nameBn: 'প্রালিন', attrs: ['pieces!', 'flavour', 'dietary', 'allergens!'] },
  { name: 'Cookie', nameBn: 'কুকি', attrs: ['weight!', 'flavour', 'dietary', 'allergens!'] },
  { name: 'Cake', nameBn: 'কেক', attrs: ['cake_size!', 'flavour', 'dietary', 'allergens!', 'occasion'] },
  { name: 'Pastry', nameBn: 'পেস্ট্রি', attrs: ['pieces!', 'flavour', 'dietary', 'allergens!'] },
  { name: 'Traditional sweet', nameBn: 'ঐতিহ্যবাহী মিষ্টি', attrs: ['weight!', 'flavour', 'dietary', 'allergens!', 'occasion'] },
  { name: 'Gift box', nameBn: 'গিফট বক্স', attrs: ['pieces!', 'occasion', 'dietary', 'allergens!'] },
];

const CATEGORIES: [slug: string, en: string, bn: string, descEn: string][] = [
  ['chocolates', 'Chocolates', 'চকলেট', 'Bars and bites made with carefully sourced cocoa.'],
  ['pralines', 'Pralines', 'প্রালিন', 'Hand-filled pralines in small, giftable boxes.'],
  ['cookies', 'Cookies', 'কুকিজ', 'Baked fresh, packed to stay crisp.'],
  ['cakes', 'Cakes', 'কেক', 'Celebration cakes, made to order.'],
  ['pastries', 'Pastries', 'পেস্ট্রি', 'Delicate pastries, baked daily.'],
  ['traditional-sweets', 'Traditional Sweets', 'ঐতিহ্যবাহী মিষ্টি', 'Classic Bengali sweets, made the old way.'],
  ['gift-boxes', 'Gift Boxes', 'গিফট বক্স', 'Curated boxes for every occasion.'],
];

export async function seedCatalogueStructure(prisma: PrismaClient) {
  const attrId = new Map<string, string>();
  for (const a of ATTRIBUTES) {
    const row =
      (await prisma.attribute.findUnique({ where: { key: a.key } })) ??
      (await prisma.attribute.create({
        data: { key: a.key, name: a.name, nameBn: a.nameBn, kind: a.kind, role: a.role, isMulti: a.isMulti ?? false, unit: a.unit ?? null },
      }));
    attrId.set(a.key, row.id);
    for (const [i, [value, label, labelBn]] of (a.options ?? []).entries()) {
      await prisma.attributeOption.upsert({
        where: { attributeId_value: { attributeId: row.id, value } },
        create: { attributeId: row.id, value, label, labelBn, sortOrder: i },
        update: {}, // never overwrite an admin's edit
      });
    }
  }

  for (const t of TYPES) {
    const existing = await prisma.productType.findUnique({ where: { name: t.name } });
    if (existing) continue;
    const row = await prisma.productType.create({ data: { name: t.name, nameBn: t.nameBn } });
    await prisma.productTypeAttribute.createMany({
      data: t.attrs.map((spec, i) => {
        const required = spec.endsWith('!');
        const key = spec.replace('!', '');
        return { productTypeId: row.id, attributeId: attrId.get(key)!, isRequired: required, isFilterable: true, sortOrder: i };
      }),
    });
  }

  for (const [i, [slug, en, bn, descEn]] of CATEGORIES.entries()) {
    if (await prisma.category.findUnique({ where: { slug } })) continue;
    await prisma.category.create({
      data: {
        slug,
        sortOrder: i,
        translations: { create: [{ locale: Locale.en, name: en, description: descEn }, { locale: Locale.bn, name: bn }] },
      },
    });
  }
  console.log(`catalogue: ${ATTRIBUTES.length} attributes, ${TYPES.length} product types, ${CATEGORIES.length} categories`);
}
