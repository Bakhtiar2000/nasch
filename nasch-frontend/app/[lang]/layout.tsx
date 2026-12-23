import { notFound } from "next/navigation";
import localFont from "next/font/local";
import { isLocale, LOCALES } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";
import { LocaleProvider } from "@/components/locale-provider";
import "../globals.css";
import { SITE_URL } from "@/lib/seo";

const inter = localFont({
  src: "../fonts/inter-latin-wght-normal.woff2",
  variable: "--font-inter",
  display: "swap",
});
const bengali = localFont({
  src: "../fonts/noto-sans-bengali-bengali-wght-normal.woff2",
  variable: "--font-bengali",
  display: "swap",
});
const cormorant = localFont({
  src: "../fonts/cormorant-garamond-latin-wght-normal.woff2",
  variable: "--font-cormorant",
  display: "swap",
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
