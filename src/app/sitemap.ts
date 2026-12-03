import type { MetadataRoute } from "next";
import { listCategories, listProducts } from "@/modules/catalog";
import { absoluteUrl } from "@/shared/seo";
import { logger } from "@/shared/logging";

/**
 * sitemap.xml
 *
 * The full list of pages worth finding: the shop, every category view, every
 * shoe, and the two policy pages (a shopper checks those before buying, and
 * they are a trust signal).
 *
 * Generated from the database, so a new product appears without anyone
 * remembering to edit this file. That also means it is the one place in the
 * build that must talk to Postgres: if the database is unreachable, the static
 * pages are still listed rather than failing the whole deploy.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticEntries: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), changeFrequency: "weekly", priority: 1 },
    { url: absoluteUrl("/products"), changeFrequency: "daily", priority: 0.9 },
    { url: absoluteUrl("/privacy"), changeFrequency: "yearly", priority: 0.2 },
    { url: absoluteUrl("/refund-policy"), changeFrequency: "yearly", priority: 0.2 },
  ];

  try {
    const [categories, products] = await Promise.all([listCategories(), listProducts()]);

    const categoryEntries: MetadataRoute.Sitemap = categories.map((category) => ({
      url: absoluteUrl(`/products?category=${category.slug}`),
      changeFrequency: "weekly",
      priority: 0.8,
    }));

    const productEntries: MetadataRoute.Sitemap = products.map((product) => ({
      url: absoluteUrl(`/products/${product.slug}`),
      lastModified: product.updatedAt,
      changeFrequency: "weekly",
      priority: 0.7,
    }));

    return [...staticEntries, ...categoryEntries, ...productEntries];
  } catch (error) {
    logger.warn("seo.sitemap_catalog_unavailable", {
      reason: "the catalog query failed, so only the static pages are listed",
      detail: error instanceof Error ? error.message : String(error),
    });

    return staticEntries;
  }
}
