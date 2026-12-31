import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { siteConfig } from "@/site.config";

// The shared-link picture for every page that has no picture of its own
// (product, page and post metadata set their own image and win). The picture
// itself is the logo on cocoa, drawn by `npm run brand:build` (D-88); this
// route keeps its address (/opengraph-image, lib/seo.ts DEFAULT_OG_IMAGE).

export const alt = `${siteConfig.brand.name}: a little bite of delight`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const picture = `data:image/png;base64,${(
  await readFile(join(process.cwd(), "public", "brand", "og-default.png"))
).toString("base64")}`;

export default function Image() {
  return new ImageResponse(
    // eslint-disable-next-line @next/next/no-img-element -- next/og renders plain <img>
    <img src={picture} width={size.width} height={size.height} alt="" />,
    size,
  );
}
