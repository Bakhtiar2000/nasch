import { notFound } from "next/navigation";
import localFont from "next/font/local";
import { isLocale, LOCALES } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";
import { LocaleProvider } from "@/components/locale-provider";
import "../globals.css";
import { SITE_URL } from "@/lib/seo";

// Not preloaded (D-64). One layout serves both languages, so a preload here
// would fetch all three faces (192 kB) on every page, ahead of the photo that
// is the page's largest paint, on a phone's slow link (docs/WEB_VITALS.md).
// Unpreloaded, each face is fetched once the stylesheet shows the page uses it;
// text paints at once in a size-matched fallback (`swap`).
const inter = localFont({
  src: "../fonts/inter-latin-wght-normal.woff2",
  variable: "--font-inter",
  display: "swap",
  preload: false,
});
const bengali = localFont({
  src: "../fonts/noto-sans-bengali-bengali-wght-normal.woff2",
  variable: "--font-bengali",
  display: "swap",
  preload: false,
});
const cormorant = localFont({
  src: "../fonts/cormorant-garamond-latin-wght-normal.woff2",
  variable: "--font-cormorant",
  display: "swap",
  preload: false,
  // A serif display face: matched against a serif fallback, it shifts less on swap.
  adjustFontFallback: "Times New Roman",
});

export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

export default async function RootLayout({
  children,
  params,
}: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <html
      lang={lang}
      className={`${inter.variable} ${bengali.variable} ${cormorant.variable}`}
    >
      <body className="min-h-dvh bg-cream text-cocoa antialiased">
        <LocaleProvider locale={lang} messages={getMessages(lang)}>
          {children}
        </LocaleProvider>
      </body>
    </html>
  );
}

export const metadata = {
  // Canonical, hreflang and Open Graph paths resolve against the public origin.
  metadataBase: new URL(SITE_URL),
  title: { default: "NASCH", template: "%s · NASCH" },
  description: "A little bite of delight",
};
