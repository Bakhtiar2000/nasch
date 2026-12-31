import type { MetadataRoute } from "next";
import { BRAND_ICONS } from "@/lib/brand";
import { siteConfig } from "@/site.config";

/** The web-app manifest: name, colours and home-screen icons (D-88). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: siteConfig.brand.name,
    short_name: "Nasch",
    description: "A little bite of delight",
    start_url: "/",
    display: "browser",
    background_color: siteConfig.brand.colors.cream,
    theme_color: siteConfig.brand.colors.cocoa,
    icons: [
      { src: BRAND_ICONS.icon192, sizes: "192x192", type: "image/png" },
      { src: BRAND_ICONS.icon512, sizes: "512x512", type: "image/png" },
      {
        src: BRAND_ICONS.maskable512,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
