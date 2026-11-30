import { and, asc, desc, eq, gte, ilike, inArray, lte, sql, type SQL } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/shared/db";
import { categories, productImages, products, productVariants } from "./schema";
import type { Category, Product, ProductImage, ProductVariant } from "./schema";

/**
 * Module / catalog — queries
 * --------------------------
 * Read-only in the MVP (shoes come from the seed script). Pages call these and
 * never touch Drizzle themselves.
 *
 * Filters arrive from the URL as strings, so each one is treated as an optional
 * refinement rather than trusted input: an unknown size simply matches nothing.
 */

export interface ProductFilters {
  category?: string;
  search?: string;
  sizes?: number[];
  minPriceCents?: number;
  maxPriceCents?: number;
}

export interface ProductCard extends Product {
  categoryName: string;
  categorySlug: string;
  inStock: boolean;
  totalStock: number;
}

export interface ProductDetail extends ProductCard {
  images: ProductImage[];
  variants: ProductVariant[];
}

export async function listCategories(): Promise<Category[]> {
  // Categories are four rows that change roughly never, and the home page
  // renders them in its static shell. `use cache` makes them part of the
  // prerendered HTML instead of a dynamic hole; the tag lets a future admin
  // action call revalidateTag("catalog:categories") to publish an edit.
  "use cache";
  cacheLife("hours");
  cacheTag("catalog:categories");

  return db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.name));
}

/** Stock is aggregated in SQL so the PLP never ships a variant list per card. */
const stockSubquery = db
  .select({
    productId: productVariants.productId,
    totalStock: sql<number>`coalesce(sum(${productVariants.stock}), 0)::int`.as("total_stock"),
  })
  .from(productVariants)
  .groupBy(productVariants.productId)
  .as("stock");

export async function listProducts(filters: ProductFilters = {}): Promise<ProductCard[]> {
  const conditions = [];

  if (filters.category) {
    conditions.push(eq(categories.slug, filters.category));
  }

  if (filters.search) {
    const term = `%${filters.search.trim()}%`;
    conditions.push(ilike(products.name, term));
  }

  if (typeof filters.minPriceCents === "number") {
    conditions.push(gte(products.priceCents, filters.minPriceCents));
  }

  if (typeof filters.maxPriceCents === "number") {
    conditions.push(lte(products.priceCents, filters.maxPriceCents));
  }

  if (filters.sizes && filters.sizes.length > 0) {
    // A shoe matches if *any* of its variants is one of the requested sizes.
    conditions.push(
      inArray(
        products.id,
        db
          .select({ productId: productVariants.productId })
          .from(productVariants)
          .where(inArray(productVariants.size, filters.sizes)),
      ),
    );
  }

  const rows = await db
    .select({
      product: products,
      categoryName: categories.name,
      categorySlug: categories.slug,
      totalStock: stockSubquery.totalStock,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .leftJoin(stockSubquery, eq(stockSubquery.productId, products.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(products.isFeatured), asc(products.name));

  return rows.map((row) => ({
    ...row.product,
    categoryName: row.categoryName,
    categorySlug: row.categorySlug,
    totalStock: row.totalStock ?? 0,
    inStock: (row.totalStock ?? 0) > 0,
  }));
}

export async function listFeaturedProducts(limit = 3): Promise<ProductCard[]> {
  const all = await listProducts();
  return all.filter((product) => product.isFeatured).slice(0, limit);
}

async function loadProductDetail(where: SQL<unknown>): Promise<ProductDetail | null> {
  const [row] = await db
    .select({
      product: products,
      categoryName: categories.name,
      categorySlug: categories.slug,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(where)
    .limit(1);

  if (!row) return null;

  const [images, variants] = await Promise.all([
    db
      .select()
      .from(productImages)
      .where(eq(productImages.productId, row.product.id))
      .orderBy(asc(productImages.sortOrder)),
    db
      .select()
      .from(productVariants)
      .where(eq(productVariants.productId, row.product.id))
      .orderBy(asc(productVariants.size)),
  ]);

  const totalStock = variants.reduce((sum, variant) => sum + variant.stock, 0);

  return {
    ...row.product,
    categoryName: row.categoryName,
    categorySlug: row.categorySlug,
    totalStock,
    inStock: totalStock > 0,
    images,
    variants,
  };
}

export async function getProductBySlug(slug: string): Promise<ProductDetail | null> {
  return loadProductDetail(eq(products.slug, slug));
}

/** Same shape as the PDP, looked up by id — for the admin edit screen. */
export async function getProductById(id: string): Promise<ProductDetail | null> {
  return loadProductDetail(eq(products.id, id));
}

/** Variants for a set of ids, used by the cart to price what it holds. */
export async function getVariantsByIds(ids: string[]) {
  if (ids.length === 0) return [];

  return db
    .select({
      variant: productVariants,
      product: products,
    })
    .from(productVariants)
    .innerJoin(products, eq(productVariants.productId, products.id))
    .where(inArray(productVariants.id, ids));
}

/** The distinct sizes that exist across the catalog — for the PLP size filter. */
export async function listAvailableSizes(): Promise<number[]> {
  const rows = await db
    .selectDistinct({ size: productVariants.size })
    .from(productVariants)
    .orderBy(asc(productVariants.size));

  return rows.map((row) => row.size);
}
