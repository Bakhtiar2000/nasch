/**
 * Builds every logo file from scripts/brand/art.mjs (D-88):
 *
 *   public/brand/   what the site serves (logo SVGs, share picture, app icons)
 *   app/            favicon.ico, icon.svg, apple-icon.png (Next file conventions)
 *   lib/brand.ts    the served files' paths and sizes, for <Image>
 *   ../brand/       the brand kit for everything else (print, social, partners)
 *
 * Run `npm run brand:build` after changing the art or the brand colours in
 * site.config.ts, and commit what it writes.
 */
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as fontkit from "fontkit";
import sharp from "sharp";
import { format } from "prettier";
import { siteConfig } from "../../site.config.ts";
import { createArt, svgDoc, canvas } from "./art.mjs";

const app = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const kit = join(app, "..", "brand");
const pub = join(app, "public", "brand");
const C = siteConfig.brand.colors;

const font = (w) =>
  fontkit.openSync(
    join(
      app,
      "node_modules",
      "@fontsource",
      "fredoka",
      "files",
      `fredoka-latin-${w}-normal.woff2`,
    ),
  );
const art = createArt({ bold: font(700), medium: font(500), colors: C });

const written = [];
function write(path, data) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, data);
  written.push(path);
}
const png = (svg) =>
  sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();

/** An .ico holding PNG images (every browser since IE Vista reads them). */
function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(pngs.length, 4);
  let offset = head.length;
  pngs.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(size >= 256 ? 0 : size, e);
    head.writeUInt8(size >= 256 ? 0 : size, e + 1);
    head.writeUInt16LE(1, e + 4);
    head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(data.length, e + 8);
    head.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...pngs.map((p) => p.data)]);
}

// A clean slate for generated folders (app/ files are overwritten one by one).
rmSync(pub, { recursive: true, force: true });
rmSync(kit, { recursive: true, force: true });

/* -------------------------------------------------------------- vectors --- */
const PAD = 8;
const vectors = {
  logo: art.logo("light"),
  logoDark: art.logo("dark"),
  wordmark: art.wordmark("light"),
  wordmarkDark: art.wordmark("dark"),
  mark: art.mark("light"),
  markDark: art.mark("dark"),
};
const files = {
  logo: "nasch-logo.svg",
  logoDark: "nasch-logo-dark.svg",
  wordmark: "nasch-wordmark.svg",
  wordmarkDark: "nasch-wordmark-dark.svg",
  mark: "nasch-mark.svg",
  markDark: "nasch-mark-dark.svg",
};
const served = {};
for (const [key, a] of Object.entries(vectors)) {
  const pad = key.startsWith("mark") ? 0 : PAD;
  const doc = svgDoc(a, { pad });
  write(join(pub, files[key]), doc);
  write(join(kit, "svg", files[key]), doc);
  served[key] = {
    src: `/brand/${files[key]}`,
    width: Math.round(a.w + 2 * pad),
    height: Math.round(a.h + 2 * pad),
  };
}
const iconSmall = art.icon({ small: true, id: "s" });
const iconFull = art.icon({ id: "f" });
write(join(app, "app", "icon.svg"), svgDoc(iconSmall));
write(join(kit, "svg", "nasch-icon.svg"), svgDoc(iconFull));

/* -------------------------------------------------------------- rasters --- */
const L = vectors.logo,
  LD = vectors.logoDark;

// Browser and app icons.
const favicon = await Promise.all(
  [16, 32, 48].map(async (size) => ({
    size,
    data: await png(svgDoc(iconSmall, { width: size, height: size })),
  })),
);
write(join(app, "app", "favicon.ico"), ico(favicon));
write(
  join(app, "app", "apple-icon.png"),
  await png(
    svgDoc(art.icon({ rounded: false, inset: 0.9, id: "a" }), {
      width: 180,
      height: 180,
    }),
  ),
);
write(
  join(pub, "icon-192.png"),
  await png(svgDoc(iconFull, { width: 192, height: 192 })),
);
write(
  join(pub, "icon-512.png"),
  await png(svgDoc(iconFull, { width: 512, height: 512 })),
);
// Maskable: the platform crops to a circle or squircle inside the middle 80%.
write(
  join(pub, "icon-maskable-512.png"),
  await png(
    svgDoc(art.icon({ rounded: false, inset: 0.72, id: "k" }), {
      width: 512,
      height: 512,
    }),
  ),
);

// The default shared-link picture (app/opengraph-image.tsx serves it).
const og = await png(canvas(1200, 630, C.cocoa, LD, { height: 430 }));
write(join(pub, "og-default.png"), og);

// Kit: logo PNGs.
const big = async (a, name, opts = {}) =>
  write(
    join(kit, "png", name),
    await png(svgDoc(a, { pad: PAD, width: 2400, ...opts })),
  );
await big(L, "nasch-logo.png");
await big(LD, "nasch-logo-dark.png");
await big(vectors.wordmark, "nasch-wordmark.png");
await big(vectors.wordmarkDark, "nasch-wordmark-dark.png");
write(
  join(kit, "png", "nasch-logo-on-cream.png"),
  await png(canvas(2400, 1600, C.cream, L, { width: 1500 })),
);
write(
  join(kit, "png", "nasch-logo-on-cocoa.png"),
  await png(canvas(2400, 1600, C.cocoa, LD, { width: 1500 })),
);
write(
  join(kit, "png", "nasch-mark.png"),
  await png(svgDoc(vectors.mark, { width: 1024, height: 1024 })),
);
write(
  join(kit, "png", "nasch-mark-dark.png"),
  await png(svgDoc(vectors.markDark, { width: 1024, height: 1024 })),
);
write(
  join(kit, "png", "nasch-icon-1024.png"),
  await png(svgDoc(iconFull, { width: 1024, height: 1024 })),
);

// Kit: social. Profile pictures are cropped to a circle: art stays inside it.
const social = (name, svg) =>
  png(svg).then((b) => write(join(kit, "social", name), b));
await social(
  "profile-cocoa-1080.png",
  canvas(1080, 1080, C.cocoa, vectors.markDark, { width: 700, dy: -10 }),
);
await social(
  "profile-cream-1080.png",
  canvas(1080, 1080, C.cream, vectors.mark, { width: 700, dy: -10 }),
);
await social(
  "profile-logo-cocoa-1080.png",
  canvas(1080, 1080, C.cocoa, LD, { width: 720 }),
);
await social(
  "profile-logo-cream-1080.png",
  canvas(1080, 1080, C.cream, L, { width: 720 }),
);
await social(
  "whatsapp-640.png",
  canvas(640, 640, C.cocoa, vectors.markDark, { width: 420, dy: -6 }),
);
await social(
  "facebook-cover-1640x624.png",
  canvas(1640, 624, C.cocoa, LD, { height: 420 }),
);
await social(
  "linkedin-cover-1584x396.png",
  canvas(1584, 396, C.cocoa, LD, { height: 270 }),
);
await social(
  "x-header-1500x500.png",
  canvas(1500, 500, C.cocoa, LD, { height: 330, dy: -20 }),
);
write(join(kit, "social", "share-1200x630.png"), og);

// Kit: favicon set, for platforms that ask for files.
write(join(kit, "favicon", "favicon.ico"), ico(favicon));
write(join(kit, "favicon", "icon.svg"), svgDoc(iconSmall));
write(
  join(kit, "favicon", "apple-touch-icon-180.png"),
  await png(
    svgDoc(art.icon({ rounded: false, inset: 0.9, id: "a" }), {
      width: 180,
      height: 180,
    }),
  ),
);
write(
  join(kit, "favicon", "icon-192.png"),
  await png(svgDoc(iconFull, { width: 192, height: 192 })),
);
write(
  join(kit, "favicon", "icon-512.png"),
  await png(svgDoc(iconFull, { width: 512, height: 512 })),
);
write(
  join(kit, "favicon", "icon-maskable-512.png"),
  await png(
    svgDoc(art.icon({ rounded: false, inset: 0.72, id: "k" }), {
      width: 512,
      height: 512,
    }),
  ),
);

/* ----------------------------------------------------------- lib/brand.ts --- */
write(
  join(app, "lib", "brand.ts"),
  await format(
    `// GENERATED by scripts/brand/build.mjs (npm run brand:build). Do not edit.
// The logo files under public/brand and their intrinsic sizes (D-88).

export const BRAND_ART = ${JSON.stringify(served, null, 2)} as const;

export const BRAND_ICONS = {
  icon192: "/brand/icon-192.png",
  icon512: "/brand/icon-512.png",
  maskable512: "/brand/icon-maskable-512.png",
} as const;
`,
    { parser: "typescript" },
  ),
);

/* ------------------------------------------------------------ kit README --- */
write(
  join(kit, "README.md"),
  `# Nasch Chocolate brand kit

Generated by \`nasch-frontend/scripts/brand/build.mjs\` (\`npm run brand:build\`).
Do not edit these files by hand: change the drawing or the colours and rebuild.

## The logo

"nasch" in Fredoka Bold with glossy milk chocolate poured over every letter,
a gold cacao crest above and "chocolate" below between gold rules. All letters
are outlines, so the files need no fonts.

| Use | File |
|---|---|
| On cream, ivory or white | \`svg/nasch-logo.svg\`, \`png/nasch-logo.png\` |
| On cocoa or any dark colour or photo | \`svg/nasch-logo-dark.svg\`, \`png/nasch-logo-dark.png\` |
| Where space is short (headers, labels, the shop's top bar) | \`svg/nasch-wordmark.svg\` / \`-dark\` |
| Square spaces (stickers, seals, watermarks) | \`svg/nasch-mark.svg\` / \`-dark\`, \`png/nasch-mark*.png\` |
| App icon or tile | \`svg/nasch-icon.svg\`, \`png/nasch-icon-1024.png\` |
| Ready-made with background | \`png/nasch-logo-on-cream.png\`, \`png/nasch-logo-on-cocoa.png\` |

Use the SVG files for print and for anything that can take them; the PNGs are
2400 px wide with a transparent background.

- **Clear space**: keep at least the height of the "n" free around the logo.
- **Smallest size**: the full logo at 120 px (3 cm) wide; below that use the
  wordmark, and below 40 px the icon.
- Do not recolour, stretch, outline or add shadows; do not set the name in
  another typeface next to it.

## Social profiles

| Where | File |
|---|---|
| Facebook, Instagram, TikTok, YouTube, LinkedIn profile picture | \`social/profile-cocoa-1080.png\` (or \`profile-cream-1080.png\`) |
| A profile picture showing the whole logo | \`social/profile-logo-cocoa-1080.png\`, \`profile-logo-cream-1080.png\` |
| WhatsApp Business | \`social/whatsapp-640.png\` |
| Facebook cover | \`social/facebook-cover-1640x624.png\` |
| LinkedIn page cover | \`social/linkedin-cover-1584x396.png\` |
| X (Twitter) header | \`social/x-header-1500x500.png\` |
| A link preview / post picture | \`social/share-1200x630.png\` |

Profile pictures are cropped to a circle; the art already sits inside it.

## Website icons

\`favicon/\` holds the browser icon (\`favicon.ico\` with 16, 32 and 48 px,
\`icon.svg\`), the Apple home-screen icon (180 px) and the Android/web-app icons
(192, 512, and 512 maskable). The shop already serves all of them.

## Colours

| Name | Hex |
|---|---|
| Cocoa | ${C.cocoa} |
| Cream | ${C.cream} |
| Ivory | ${C.ivory} |
| Caramel | ${C.caramel} |
| Gold | ${C.gold} |
`,
);

console.log(`brand: wrote ${written.length} files`);
