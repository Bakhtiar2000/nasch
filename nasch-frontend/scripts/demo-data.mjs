/**
 * Demo data for looking around a LOCAL shop: photos for every product, a home
 * banner, three customer accounts, orders in every stage, approved reviews and
 * recorded cash (so reports show revenue). Everything goes through the real
 * API, so stock, status moves, payments and reviews follow the same rules as
 * real use. Run against an API on localhost only; it refuses anything else.
 *
 *   DEMO_API=http://localhost:5000 npm run demo:data
 *
 * The API must run with THROTTLE_DISABLED=true while this runs (it signs in
 * and places orders faster than the rate limits allow). Safe to re-run:
 * products that already have a photo, an existing banner and existing
 * customers are left alone; orders are added again.
 */
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import { fromServer, toPayload } from "../lib/admin/product-form.ts";

const require = createRequire(import.meta.url);
const sharp = require("sharp");

const ORIGIN = process.env.DEMO_API ?? "http://localhost:5000";
if (!["localhost", "127.0.0.1"].includes(new URL(ORIGIN).hostname))
  throw new Error(`demo:data only talks to a local API, not ${ORIGIN}`);
const API = `${ORIGIN}/api/v1`;
const OWNER = {
  identifier: process.env.DEMO_OWNER_EMAIL ?? "owner@ui.nasch.local",
  password: process.env.DEMO_OWNER_PASSWORD ?? "Ui-Owner-Pass-1!",
};

async function call(method, path, { token, body, headers = {}, form } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: form ?? (body ? JSON.stringify(body) : undefined),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new Error(`${method} ${path} → ${res.status}: ${json.message ?? ""}`);
  return json.data;
}

// ---- pictures ------------------------------------------------------------
const PALETTE = {
  chocolates: ["#5a3426", "#24130d", "#7a4a35"],
  pralines: ["#8a3d47", "#3e1419", "#b0656d"],
  cookies: ["#c48a5c", "#6b3f22", "#e0b48a"],
  cakes: ["#9b3440", "#3a1016", "#d47a83"],
  pastries: ["#d8bda4", "#8b6a4f", "#f1e2d2"],
  "traditional-sweets": ["#e5c77f", "#8a6a24", "#f6e7bd"],
  "gift-boxes": ["#89917a", "#3c4233", "#c2c8b4"],
};
const xml = (s) =>
  s.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );

/** A clearly illustrative tile: the product's name on its category's colours. */
function art({ width, height, colours, title, subtitle }) {
  const [light, dark, accent] = colours;
  const r = Math.min(width, height) * 0.27;
  const cy = height * 0.44;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <defs>
    <radialGradient id="bg" cx="50%" cy="38%" r="80%">
      <stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/>
    </radialGradient>
    <radialGradient id="dot" cx="40%" cy="35%" r="70%">
      <stop offset="0" stop-color="${accent}"/><stop offset="1" stop-color="${dark}"/>
    </radialGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#bg)"/>
  <circle cx="${width / 2}" cy="${cy}" r="${r * 1.28}" fill="#fbf7f0" opacity="0.14"/>
  <circle cx="${width / 2}" cy="${cy}" r="${r}" fill="url(#dot)"/>
  ${
    title
      ? `<text x="50%" y="${height * 0.84}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif"
    font-size="${Math.round(width / 17)}" fill="#fbf7f0">${xml(title)}</text>`
      : ""
  }
  <text x="50%" y="${height * 0.93}" text-anchor="middle" font-family="Georgia, serif"
    font-size="${Math.round(width / 40)}" letter-spacing="8" fill="#fbf7f0" opacity="0.75">${xml(subtitle)}</text>
</svg>`;
  return sharp(Buffer.from(svg))
    .jpeg({ quality: 86, mozjpeg: true })
    .toBuffer();
}

async function upload(token, name, buffer) {
  const form = new FormData();
  form.append("file", new Blob([buffer], { type: "image/jpeg" }), name);
  return (await call("POST", "/uploads/image", { token, form })).url;
}

// ---- main ----------------------------------------------------------------
const owner = (await call("POST", "/auth/login", { body: OWNER })).accessToken;
console.log("signed in as the owner");

const types = await call("GET", "/admin/product-types", { token: owner });
const categorySlug = new Map();
const walk = (list) => {
  for (const c of list ?? []) {
    categorySlug.set(c.id, c.slug);
    walk(c.children);
  }
};
walk(await call("GET", "/categories/tree"));
const rows = await call("GET", "/admin/products?pageNumber=1&pageSize=100", {
  token: owner,
});
const products = {};
for (const row of rows) {
  let detail = await call("GET", `/admin/products/${row.id}`, { token: owner });
  if (!detail.images.length) {
    const en =
      detail.translations.find((t) => t.locale === "en")?.name ?? detail.slug;
    const category = categorySlug.get(detail.categoryId) ?? "chocolates";
    const url = await upload(
      owner,
      `${detail.slug}.jpg`,
      await art({
        width: 1200,
        height: 1200,
        colours: PALETTE[category] ?? PALETTE.chocolates,
        title: en,
        subtitle: "NASCH · DEMO PHOTO",
      }),
    );
    const form = fromServer(detail);
    form.images = [{ url, altEn: en, variantSku: "" }];
    await call("PUT", `/admin/products/${row.id}`, {
      token: owner,
      body: toPayload(
        form,
        types.find((t) => t.id === form.productTypeId),
        true,
      ),
    });
    detail = await call("GET", `/admin/products/${row.id}`, { token: owner });
  }
  products[detail.slug] = detail;
}
console.log(`photos: ${Object.keys(products).length} products have one`);

// Category tiles on the home page.
const categories = await call("GET", "/admin/categories", { token: owner });
let tiles = 0;
for (const c of categories) {
  if (c.imageUrl) continue;
  const en = c.translations.find((t) => t.locale === "en")?.name ?? c.slug;
  const imageUrl = await upload(
    owner,
    `category-${c.slug}.jpg`,
    await art({
      width: 1200,
      height: 1200,
      colours: PALETTE[c.slug] ?? PALETTE.chocolates,
      title: en,
      subtitle: "NASCH · DEMO PHOTO",
    }),
  );
  await call("PATCH", `/admin/categories/${c.id}`, {
    token: owner,
    body: {
      slug: c.slug,
      parentId: c.parentId,
      imageUrl,
      sortOrder: c.sortOrder,
      isActive: c.isActive,
      translations: c.translations.map((t) => ({
        locale: t.locale,
        name: t.name,
        ...(t.description ? { description: t.description } : {}),
        ...(t.metaTitle ? { metaTitle: t.metaTitle } : {}),
        ...(t.metaDescription ? { metaDescription: t.metaDescription } : {}),
      })),
    },
  });
  tiles++;
}
console.log(`categories: ${tiles} tiles added`);

// The hero: no words in the picture, the banner's own title sits on top.
const DEMO_HERO = "Sweet moments for every celebration";
const heroArt = async () =>
  upload(
    owner,
    "hero.jpg",
    await art({
      width: 1600,
      height: 900,
      colours: PALETTE.chocolates,
      subtitle: "NASCH · DEMO BANNER",
    }),
  );
const banners = await call("GET", "/admin/banners", { token: owner });
const demoHero = banners.find((b) => b.titleEn === DEMO_HERO);
if (demoHero && process.env.DEMO_REFRESH_BANNER) {
  await call("PATCH", `/admin/banners/${demoHero.id}`, {
    token: owner,
    body: { imageUrl: await heroArt() },
  });
  console.log("banner: home hero picture replaced");
}
if (!banners.some((b) => b.placement === "HERO")) {
  const imageUrl = await heroArt();
  await call("POST", "/admin/banners", {
    token: owner,
    body: {
      placement: "HERO",
      titleEn: DEMO_HERO,
      textEn: "Handmade chocolates, pralines and Eid gift boxes.",
      ctaEn: "Shop now",
      href: "/shop",
      imageUrl,
      isActive: true,
    },
  });
  console.log("banner: home hero added");
}

// DEMO_SKIP_ORDERS=1: pictures only. A second batch within 30 minutes would
// repeat the first one's phones, addresses and baskets and be held as
// possible duplicates (D-61).
if (process.env.DEMO_SKIP_ORDERS) {
  console.log("orders: skipped (DEMO_SKIP_ORDERS)");
  process.exit(0);
}

// Places: three Dhaka thanas, through the public location API.
const divisions = await call("GET", "/locations/divisions");
const dhakaDivision =
  divisions.find((d) => /dhaka/i.test(d.name)) ?? divisions[0];
const districts = await call(
  "GET",
  `/locations/districts?parentId=${dhakaDivision.id}`,
);
const dhaka = districts.find((d) => /^dhaka$/i.test(d.name)) ?? districts[0];
const thanas = await call("GET", `/locations/thanas?parentId=${dhaka.id}`);
const thana = (i) => thanas[i % thanas.length].id;

// Customers with accounts (reviews need one).
const CUSTOMERS = [
  {
    fullName: "Nusrat Jahan",
    phone: "01711000101",
    email: "nusrat@demo.nasch.local",
  },
  {
    fullName: "Tanvir Ahmed",
    phone: "01811000102",
    email: "tanvir@demo.nasch.local",
  },
  {
    fullName: "Farhana Islam",
    phone: "01911000103",
    email: "farhana@demo.nasch.local",
  },
];
const PASSWORD = "Demo-Customer-1!";
const tokens = {};
for (const c of CUSTOMERS) {
  try {
    await call("POST", "/auth/register", {
      body: { ...c, password: PASSWORD },
    });
  } catch (e) {
    if (!/409|already/i.test(String(e.message))) throw e;
  }
  tokens[c.phone] = (
    await call("POST", "/auth/login", {
      body: { identifier: c.phone, password: PASSWORD },
    })
  ).accessToken;
}
console.log(`customers: ${CUSTOMERS.length} accounts (password ${PASSWORD})`);

const variant = (slug, i) => {
  const v = products[slug]?.variants[i];
  if (!v) throw new Error(`no variant ${i} of ${slug}`);
  return v.id;
};
const GUESTS = {
  rafiq: { name: "Rafiq Hasan", phone: "01611000201" },
  sadia: { name: "Sadia Akter", phone: "01511000202" },
  imran: { name: "Imran Chowdhury", phone: "01311000203" },
  mitu: { name: "Mitu Das", phone: "01411000204" },
  karim: { name: "Abdul Karim", phone: "01711000205" },
};
const ORDERS = [
  {
    who: CUSTOMERS[0],
    lines: [["velvet-dark-70", 1, 2]],
    to: "DELIVERED",
    review: [5, "Silky and not too sweet. The 100 g bar disappeared in a day."],
  },
  {
    who: CUSTOMERS[1],
    lines: [
      ["assorted-pralines", 1, 1],
      ["chocolate-chunk-cookies", 0, 1],
    ],
    to: "DELIVERED",
    review: [
      4,
      "Beautiful box and fresh pralines; the coffee one is my favourite.",
    ],
  },
  {
    who: CUSTOMERS[2],
    lines: [["eid-celebration-box", 0, 1]],
    to: "DELIVERED",
    review: [
      5,
      "Sent it to my parents for Eid. Packed well and arrived on time.",
    ],
  },
  { who: GUESTS.rafiq, lines: [["milk-hazelnut-bar", 0, 3]], to: "SHIPPED" },
  { who: GUESTS.sadia, lines: [["rasmalai-box", 1, 1]], to: "READY_TO_SHIP" },
  {
    who: CUSTOMERS[0],
    lines: [
      ["salted-caramel-white", 0, 2],
      ["pistachio-praline", 0, 1],
    ],
    to: "PROCESSING",
  },
  { who: GUESTS.imran, lines: [["oat-almond-cookies", 0, 2]], to: "CONFIRMED" },
  { who: GUESTS.mitu, lines: [["almond-croissant", 1, 1]], to: "PENDING" },
  {
    who: CUSTOMERS[1],
    lines: [["chocolate-chunk-cookies", 1, 1]],
    to: "PENDING",
  },
  { who: GUESTS.karim, lines: [["velvet-dark-70", 0, 1]], to: "CANCELLED" },
];
const PATH = {
  PENDING: [],
  CONFIRMED: ["CONFIRMED"],
  PROCESSING: ["CONFIRMED", "PROCESSING"],
  READY_TO_SHIP: ["CONFIRMED", "PROCESSING", "READY_TO_SHIP"],
  SHIPPED: ["CONFIRMED", "PROCESSING", "READY_TO_SHIP", "SHIPPED"],
  DELIVERED: ["CONFIRMED", "PROCESSING", "READY_TO_SHIP", "DELIVERED"],
  CANCELLED: ["CANCELLED"],
};

let n = 0;
for (const [i, o] of ORDERS.entries()) {
  const cart = randomBytes(32).toString("hex");
  const auth = "fullName" in o.who ? tokens[o.who.phone] : undefined;
  for (const [slug, index, quantity] of o.lines)
    await call("POST", "/cart/items", {
      token: auth,
      headers: { "x-cart-token": cart },
      body: { variantId: variant(slug, index), quantity },
    });
  const name = o.who.fullName ?? o.who.name;
  const placed = await call("POST", "/orders", {
    token: auth,
    headers: {
      "x-cart-token": cart,
      "Idempotency-Key": randomBytes(16).toString("hex"),
    },
    body: {
      customerName: name,
      customerPhone: o.who.phone,
      ...(o.who.email ? { customerEmail: o.who.email } : {}),
      address: {
        recipientName: name,
        phone: o.who.phone,
        thanaId: thana(i),
        line1: `House ${10 + i}, Road ${3 + (i % 7)}`,
        postalCode: "1212",
      },
      paymentMethod: "COD",
    },
  });
  for (const status of PATH[o.to])
    await call("PATCH", `/admin/orders/${placed.id}/status`, {
      token: owner,
      body: {
        status,
        ...(status === "CANCELLED"
          ? { note: "Customer changed their mind" }
          : {}),
      },
    });
  if (o.to === "DELIVERED") {
    await call("POST", `/admin/orders/${placed.id}/cash`, {
      token: owner,
      body: { reference: `DEMO-CASH-${placed.orderNumber}` },
    });
    if (o.review && auth) {
      const [rating, body] = o.review;
      const review = await call("POST", `/products/${o.lines[0][0]}/reviews`, {
        token: auth,
        body: { rating, body },
      });
      await call("POST", `/admin/reviews/${review.id}/moderate`, {
        token: owner,
        body: { status: "APPROVED" },
      });
    }
  }
  n++;
  console.log(`order ${placed.orderNumber}: ${name}, ${o.to}`);
}
console.log(`done: ${n} orders`);
