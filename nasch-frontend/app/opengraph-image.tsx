import { ImageResponse } from "next/og";

// The shared-link picture for every page that has no picture of its own
// (product, page and post metadata set their own image and win). It sits at
// the app root, not under [lang], so both languages share one unprefixed URL
// (a `/bn/...` URL would answer with a redirect); proxy.ts leaves it alone.
// Latin text only: the image renderer cannot read the woff2 Bengali font, and
// the wordmark is the same in both languages. Colours are the design tokens
// (cocoa, ivory, caramel); keep them in step with globals.css.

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
        background: "#39251f",
        color: "#fbf7f0",
      }}
    >
      <div style={{ fontSize: 150, letterSpacing: 24, fontWeight: 600 }}>
        NASCH
      </div>
      <div
        style={{
          width: 120,
          height: 4,
          background: "#b87950",
          marginTop: 28,
          marginBottom: 36,
        }}
      />
      <div style={{ fontSize: 44, opacity: 0.9 }}>A little bite of delight</div>
    </div>,
    size,
  );
}
