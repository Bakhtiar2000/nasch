import localFont from "next/font/local";
import "./globals.css";
import { SITE_URL } from "@/lib/seo";
import { brandCss, siteConfig } from "@/site.config";

// Not preloaded (D-64). A preload here would fetch both faces on every page, ahead of the photo that
// is the page's largest paint, on a phone's slow link (docs/WEB_VITALS.md).
// Unpreloaded, each face is fetched once the stylesheet shows the page uses it;
// text paints at once in a size-matched fallback (`swap`).
const inter = localFont({
  src: "./fonts/inter-latin-wght-normal.woff2",
  variable: "--font-inter",
  display: "swap",
  preload: false,
});
const cormorant = localFont({
  src: "./fonts/cormorant-garamond-latin-wght-normal.woff2",
  variable: "--font-cormorant",
  display: "swap",
  preload: false,
  // A serif display face: matched against a serif fallback, it shifts less on swap.
  adjustFontFallback: "Times New Roman",
});

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${cormorant.variable}`}>
      <head>
        {/* Brand colours from site.config.ts, read by the Tailwind tokens. */}
        <style dangerouslySetInnerHTML={{ __html: brandCss() }} />
      </head>
      <body className="min-h-dvh bg-cream text-cocoa antialiased">
        {children}
      </body>
    </html>
  );
}

export const viewport = { themeColor: siteConfig.brand.colors.cocoa };

export const metadata = {
  // Canonical and Open Graph paths resolve against the public origin.
  metadataBase: new URL(SITE_URL),
  title: { default: "NASCH", template: "%s · NASCH" },
  description: "A little bite of delight",
};
