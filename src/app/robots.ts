import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/shared/seo";

/**
 * robots.txt
 *
 * Two jobs: point crawlers at the sitemap, and keep the parts of the shop that
 * only make sense to one signed-in person out of the crawl. The bag, checkout,
 * account and order pages carry a shopper's own data and change per cookie; the
 * admin panel is not public at all; the API routes answer nothing a crawler can
 * use.
 *
 * `Disallow` stops crawling, not indexing — these pages also send
 * `X-Robots-Tag: noindex` through the `robots: noIndex` metadata, which is what
 * actually keeps a linked URL out of a result.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/account",
          "/cart",
          "/checkout",
          "/orders",
          "/forgot-password",
          "/reset-password",
          "/api/",
        ],
      },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
