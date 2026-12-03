import { site } from "./site";
import { imageUrl } from "./storage";

/**
 * Shared / seo
 * ------------
 * The pieces search engines and link previews need: absolute URLs, a robots
 * directive for pages that must stay out of the index, and Product structured
 * data for the shoe pages.
 *
 * Absolute URLs matter more than they look. `metadataBase` in the root layout
 * resolves relative ones, but structured data and sitemaps are read outside a
 * page render, so they can only contain full URLs.
 */

/** `"/products"` → `"https://stride.example/products"`. Absolute input is kept. */
export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;

  const base = site.url.replace(/\/+$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * For pages that exist but must never be indexed: the bag, checkout, account
 * pages, order pages and the admin panel. `follow: false` as well, so a crawler
 * that lands on one does not wander the rest of them.
 *
 * A `Disallow` in robots.txt is not enough on its own — it stops crawling, not
 * indexing, and a linked URL can still be listed. This is the directive that
 * actually keeps them out.
 */
export const noIndex = { index: false, follow: false } as const;

/**
 * The parts of a product this module needs. Structural rather than importing
 * the catalog type, so shared code keeps not depending on feature modules.
 */
interface StructuredProduct {
  slug: string;
  name: string;
  description: string;
  imageKey: string;
  colorway: string;
  priceCents: number;
  compareAtCents: number | null;
  images: { imageKey: string }[];
  variants: { sku: string }[];
  categoryName: string;
  totalStock: number;
}

/**
 * schema.org Product, as JSON text ready for a <script> tag.
 *
 * This is what lets a result show the price and "In stock" instead of a plain
 * blue link, and what shopping surfaces read. Everything here comes from the
 * database — an invented rating or review count is exactly the kind of markup
 * Google penalises — so `aggregateRating` is deliberately absent until real
 * reviews exist.
 *
 * `<` is escaped because the string is injected into HTML: a product name
 * containing `</script>` must not be able to close the tag.
 */
export function productJsonLd(product: StructuredProduct): string {
  const imageKeys = [product.imageKey, ...product.images.map((image) => image.imageKey)];

  const data = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    image: Array.from(new Set(imageKeys.filter((key) => key.length > 0))).map((key) =>
      absoluteUrl(imageUrl(key)),
    ),
    sku: product.variants[0]?.sku ?? product.slug,
    color: product.colorway || undefined,
    category: product.categoryName,
    brand: { "@type": "Brand", name: site.name },
    offers: {
      "@type": "Offer",
      url: absoluteUrl(`/products/${product.slug}`),
      priceCurrency: site.currency.toUpperCase(),
      price: (product.priceCents / 100).toFixed(2),
      availability:
        product.totalStock > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", name: site.name },
    },
  };

  return JSON.stringify(data).replace(/</g, "\\u003c");
}
