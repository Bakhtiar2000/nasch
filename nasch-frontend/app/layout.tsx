import { Playfair_Display, Poppins } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { SITE_URL } from "@/lib/seo";
import { brandCss, siteConfig } from "@/site.config";

// Google Fonts, self-hosted at build time by Next (no runtime request to
// Google). Not preloaded (D-64). A preload here would fetch both faces on
// every page, ahead of the photo that is the page's largest paint, on a
// phone's slow link (docs/WEB_VITALS.md). Unpreloaded, each face is fetched
// once the stylesheet shows the page uses it; text paints at once in a
// size-matched fallback (`swap`).
//
// Poppins: a geometric sans used across premium e-commerce storefronts, for
// body copy and UI. Playfair Display: a high-contrast display serif, the
// standard choice for luxury confectionery branding, for headings.
const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
  preload: false,
});
const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
  display: "swap",
  preload: false,
});

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${poppins.variable} ${playfair.variable}`}>
      <head>
        {/* Brand colours from site.config.ts, read by the Tailwind tokens. */}
        <style dangerouslySetInnerHTML={{ __html: brandCss() }} />
      </head>
      <body className="min-h-dvh bg-cream text-cocoa antialiased">
        {children}
        {/* Notices for the shop and the console alike (D-110). */}
        <Toaster />
      </body>
    </html>
  );
}

export const viewport = { themeColor: siteConfig.brand.colors.cocoa };

export const metadata = {
  // Canonical and Open Graph paths resolve against the public origin.
  metadataBase: new URL(SITE_URL),
  title: {
    default: siteConfig.brand.name,
    template: `%s · ${siteConfig.brand.name}`,
  },
  description: "A little bite of delight",
};
