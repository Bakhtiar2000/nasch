import { ImageResponse } from "next/og";
import { siteConfig } from "@/site.config";

// The shared-link picture for every page that has no picture of its own
// (product, page and post metadata set their own image and win). Colours come
// from site.config.ts.

export const alt = "NASCH: a little bite of delight";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: siteConfig.brand.colors.cocoa,
        color: siteConfig.brand.colors.ivory,
      }}
    >
      <div style={{ fontSize: 150, letterSpacing: 24, fontWeight: 600 }}>
        NASCH
      </div>
      <div
        style={{
          width: 120,
          height: 4,
          background: siteConfig.brand.colors.caramel,
          marginTop: 28,
          marginBottom: 36,
        }}
      />
      <div style={{ fontSize: 44, opacity: 0.9 }}>A little bite of delight</div>
    </div>,
    size,
  );
}
