"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { assertAdmin } from "@/modules/auth";
import { db } from "@/shared/db";
import { logger } from "@/shared/logging";
import { productImages, products, productVariants } from "./schema";

/**
 * Module / catalog — admin write side
 * -----------------------------------
 * Products used to arrive only from the seed script. These are the same writes,
 * driven by the /admin forms instead of a file on disk.
 *
 * Two rules hold for every action here:
 *  - `assertAdmin()` first. A Server Action is a public HTTP endpoint, so hiding
 *    the form protects nothing.
 *  - Failure is reported by redirecting back with `?error=` — the forms are
 *    plain <form>s, so they work without client JavaScript.
 */

const MAX_PRICE_CENTS = 10_000_000; // $100,000 — a typo guard, not a price list.

function firstError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "That form isn't valid.";
}

function fail(path: string, message: string): never {
  redirect(`${path}?error=${encodeURIComponent(message)}`);
}

/** "129.99" or "$129.99" -> 12999. Null for empty or unparseable input. */
function toCents(raw: FormDataEntryValue | null): number | null {
  if (raw === null) return null;
  const cleaned = String(raw).replace(/[$,\s]/g, "");
  if (cleaned === "") return null;
  const amount = Number(cleaned);
  if (!Number.isFinite(amount)) return null;
  return Math.round(amount * 100);
}

function toInt(raw: FormDataEntryValue | null, fallback: number): number {
  const value = Number(String(raw ?? "").trim());
  return Number.isFinite(value) ? Math.trunc(value) : fallback;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** Variant SKUs are derived from the slug, so they stay readable and unique. */
function skuFor(slug: string, size: number): string {
  return `STR-${slug.toUpperCase().replace(/-/g, "")}-${String(size).replace(".", "")}`;
}

/** "8, 9, 9.5 10" -> [8, 9, 9.5, 10] */
function parseSizes(raw: string): number[] {
  const sizes = raw
    .split(/[,\s]+/)
    .map((part) => Number(part.trim()))
    .filter((size) => Number.isFinite(size) && size >= 1 && size <= 20);

  return Array.from(new Set(sizes)).sort((a, b) => a - b);
}

const productSchema = z.object({
  name: z.string().trim().min(1, "Give the product a name.").max(120),
  slug: z
    .string()
    .trim()
    .min(1, "The slug can't be empty.")
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "The slug must be lowercase words separated by dashes."),
  description: z.string().trim().min(1, "Add a description.").max(4000),
  colorway: z.string().trim().max(120),
  categoryId: z.uuid("Choose a category."),
  priceCents: z.number().int().min(1, "Set a price above zero.").max(MAX_PRICE_CENTS),
  compareAtCents: z.number().int().min(1).max(MAX_PRICE_CENTS).nullable(),
  imageKey: z.string().trim().min(1, "Add an image URL or key.").max(1000),
  isFeatured: z.boolean(),
});

function readProductForm(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const slugInput = String(formData.get("slug") ?? "").trim();
  const compareAt = toCents(formData.get("compareAt"));

  return productSchema.safeParse({
    name,
    slug: slugify(slugInput.length > 0 ? slugInput : name),
    description: String(formData.get("description") ?? ""),
    colorway: String(formData.get("colorway") ?? ""),
    categoryId: String(formData.get("categoryId") ?? ""),
    priceCents: toCents(formData.get("price")) ?? -1,
    compareAtCents: compareAt !== null && compareAt > 0 ? compareAt : null,
    imageKey: String(formData.get("imageKey") ?? ""),
    isFeatured: formData.get("isFeatured") === "on",
  });
}

/**
 * The categories list is cached (`use cache` in listCategories), so an explicit
 * tag update is needed; everything else that shows products reads them per
 * request and is covered by revalidating the layout.
 */
function revalidateCatalog() {
  updateTag("catalog:categories");
  revalidatePath("/", "layout");
}

export async function createProduct(formData: FormData): Promise<void> {
  await assertAdmin();

  const parsed = readProductForm(formData);
  if (!parsed.success) fail("/admin/products/new", firstError(parsed.error));

  const data = parsed.data;
  const sizes = parseSizes(String(formData.get("sizes") ?? ""));
  if (sizes.length === 0) fail("/admin/products/new", "Add at least one size, for example: 8, 9, 9.5, 10.");

  const stock = Math.max(0, toInt(formData.get("stock"), 0));

  const [clash] = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.slug, data.slug))
    .limit(1);

  if (clash) fail("/admin/products/new", `The slug "${data.slug}" is already used.`);

  const productId = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(products)
      .values({
        slug: data.slug,
        name: data.name,
        description: data.description,
        colorway: data.colorway,
        categoryId: data.categoryId,
        priceCents: data.priceCents,
        compareAtCents: data.compareAtCents,
        imageKey: data.imageKey,
        isFeatured: data.isFeatured,
      })
      .returning({ id: products.id });

    if (!created) throw new Error("Could not create product");

    await tx.insert(productImages).values({
      productId: created.id,
      imageKey: data.imageKey,
      alt: `${data.name} in ${data.colorway}`.trim(),
      sortOrder: 0,
    });

    await tx
      .insert(productVariants)
      .values(sizes.map((size) => ({ productId: created.id, size, sku: skuFor(data.slug, size), stock })));

    return created.id;
  });

  logger.info("catalog.product_created", { productId, slug: data.slug, sizes: sizes.length });
  revalidateCatalog();
  redirect(`/admin/products/${productId}?saved=1`);
}

export async function updateProduct(formData: FormData): Promise<void> {
  await assertAdmin();

  const productId = String(formData.get("productId") ?? "");
  if (!z.uuid().safeParse(productId).success) fail("/admin/products", "That product id isn't valid.");

  const parsed = readProductForm(formData);
  if (!parsed.success) fail(`/admin/products/${productId}`, firstError(parsed.error));

  const data = parsed.data;

  const [clash] = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.slug, data.slug))
    .limit(1);

  if (clash && clash.id !== productId) {
    fail(`/admin/products/${productId}`, `The slug "${data.slug}" is already used by another product.`);
  }

  await db
    .update(products)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(products.id, productId));

  logger.info("catalog.product_updated", { productId, slug: data.slug });
  revalidateCatalog();
  redirect(`/admin/products/${productId}?saved=1`);
}

/**
 * Deleting a product removes its images, its size variants and any cart lines
 * pointing at them (all cascading foreign keys). Past orders keep their own
 * snapshot of name, size and price, so a receipt never breaks.
 */
export async function deleteProduct(formData: FormData): Promise<void> {
  await assertAdmin();

  const productId = String(formData.get("productId") ?? "");
  if (!z.uuid().safeParse(productId).success) fail("/admin/products", "That product id isn't valid.");

  await db.delete(products).where(eq(products.id, productId));

  logger.info("catalog.product_deleted", { productId });
  revalidateCatalog();
  redirect("/admin/products?deleted=1");
}

const variantSchema = z.object({
  productId: z.uuid(),
  size: z.coerce
    .number()
    .min(1, "Sizes start at 1.")
    .max(20, "Sizes stop at 20.")
    .refine((size) => Number.isFinite(size), "That size isn't a number."),
  stock: z.coerce.number().int().min(0, "Stock can't be negative.").max(100_000),
  sku: z.string().trim().max(80),
});

export async function saveVariant(formData: FormData): Promise<void> {
  await assertAdmin();

  const productId = String(formData.get("productId") ?? "");
  const backTo = `/admin/products/${productId}`;

  const parsed = variantSchema.safeParse({
    productId,
    size: formData.get("size"),
    stock: formData.get("stock"),
    sku: String(formData.get("sku") ?? ""),
  });

  if (!parsed.success) fail(backTo, firstError(parsed.error));

  const { size, stock } = parsed.data;

  const [product] = await db
    .select({ slug: products.slug })
    .from(products)
    .where(eq(products.id, parsed.data.productId))
    .limit(1);

  if (!product) fail("/admin/products", "That product no longer exists.");

  const sku = parsed.data.sku.length > 0 ? parsed.data.sku : skuFor(product.slug, size);

  try {
    // One row per (product, size): editing an existing size updates it, adding a
    // new one inserts it. This is how stock is changed from the panel.
    await db
      .insert(productVariants)
      .values({ productId: parsed.data.productId, size, sku, stock })
      .onConflictDoUpdate({
        target: [productVariants.productId, productVariants.size],
        set: { stock, sku },
      });
  } catch {
    fail(backTo, `The SKU "${sku}" is already used by another size.`);
  }

  logger.info("catalog.variant_saved", { productId: parsed.data.productId, size, stock });
  revalidateCatalog();
  redirect(`${backTo}?saved=1`);
}

export async function deleteVariant(formData: FormData): Promise<void> {
  await assertAdmin();

  const variantId = String(formData.get("variantId") ?? "");
  const productId = String(formData.get("productId") ?? "");
  if (!z.uuid().safeParse(variantId).success || !z.uuid().safeParse(productId).success) {
    fail("/admin/products", "That size isn't valid.");
  }

  await db
    .delete(productVariants)
    .where(and(eq(productVariants.id, variantId), eq(productVariants.productId, productId)));

  logger.info("catalog.variant_deleted", { productId, variantId });
  revalidateCatalog();
  redirect(`/admin/products/${productId}?saved=1`);
}

const imageSchema = z.object({
  productId: z.uuid(),
  imageKey: z
    .string()
    .trim()
    .min(1, "Paste an image URL or a key like products/aero-runner-1.jpg.")
    .max(1000),
  alt: z.string().trim().max(200),
});

export async function addProductImage(formData: FormData): Promise<void> {
  await assertAdmin();

  const productId = String(formData.get("productId") ?? "");
  const backTo = `/admin/products/${productId}`;

  const parsed = imageSchema.safeParse({
    productId,
    imageKey: String(formData.get("imageKey") ?? ""),
    alt: String(formData.get("alt") ?? ""),
  });

  if (!parsed.success) fail(backTo, firstError(parsed.error));

  const [last] = await db
    .select({ max: sql<number>`coalesce(max(${productImages.sortOrder}), -1)::int` })
    .from(productImages)
    .where(eq(productImages.productId, parsed.data.productId));

  await db.insert(productImages).values({
    productId: parsed.data.productId,
    imageKey: parsed.data.imageKey,
    alt: parsed.data.alt,
    sortOrder: (last?.max ?? -1) + 1,
  });

  logger.info("catalog.image_added", { productId: parsed.data.productId });
  revalidateCatalog();
  redirect(`${backTo}?saved=1`);
}

export async function removeProductImage(formData: FormData): Promise<void> {
  await assertAdmin();

  const imageId = String(formData.get("imageId") ?? "");
  const productId = String(formData.get("productId") ?? "");
  if (!z.uuid().safeParse(imageId).success || !z.uuid().safeParse(productId).success) {
    fail("/admin/products", "That image isn't valid.");
  }

  await db
    .delete(productImages)
    .where(and(eq(productImages.id, imageId), eq(productImages.productId, productId)));

  logger.info("catalog.image_removed", { productId, imageId });
  revalidateCatalog();
  redirect(`/admin/products/${productId}?saved=1`);
}
