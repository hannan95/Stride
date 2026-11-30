import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { getProductById, listCategories } from "@/modules/catalog";
import {
  addProductImage,
  deleteProduct,
  deleteVariant,
  removeProductImage,
  saveVariant,
  updateProduct,
} from "@/modules/catalog/admin-actions";
import { formatPrice, formatSize } from "@/shared/site";
import { imageUrl } from "@/shared/storage";
import { ConfirmSubmit } from "../../confirm-submit";
import { ErrorNote, ProductFields, SavedNote } from "../../product-fields";

export const metadata = { title: "Edit product" };

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
}

export default function EditProductPage({ params, searchParams }: PageProps) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading product…</p>}>
      <EditProduct params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EditProduct({ params, searchParams }: PageProps) {
  const { id } = await params;
  const query = await searchParams;

  // The route param reaches a uuid column: reject anything else before it does.
  if (!z.uuid().safeParse(id).success) notFound();

  const [product, categories] = await Promise.all([getProductById(id), listCategories()]);
  if (!product) notFound();

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/admin/products"
            className="text-xs font-semibold text-muted underline underline-offset-4"
          >
            ← All products
          </Link>
          <h2 className="mt-2 text-xl font-black tracking-tight">{product.name}</h2>
          <p className="text-xs text-muted">
            <Link href={`/products/${product.slug}`} className="underline underline-offset-4">
              View on storefront
            </Link>{" "}
            · {product.totalStock} pairs in stock
          </p>
        </div>
        <p className="tabular text-lg font-semibold">{formatPrice(product.priceCents)}</p>
      </div>

      <ErrorNote message={query.error} />
      <SavedNote show={query.saved === "1"} />

      {/* --- Product details ------------------------------------------------ */}
      <form action={updateProduct} className="space-y-6 rounded-2xl border border-ink/10 p-5">
        <h3 className="text-sm font-bold">Details</h3>
        <input type="hidden" name="productId" value={product.id} />
        <ProductFields categories={categories} product={product} />
        <button
          type="submit"
          className="rounded-full bg-ink px-6 py-3 text-sm font-bold text-paper"
        >
          Save product
        </button>
      </form>

      {/* --- Sizes and stock ------------------------------------------------ */}
      <section className="rounded-2xl border border-ink/10 p-5">
        <h3 className="text-sm font-bold">Sizes and stock</h3>
        <p className="mt-1 text-xs text-muted">
          Edit stock or SKU in place and press Save on that row. Changing a size moves the row to
          the new size — its stock and SKU are kept.
        </p>

        <div className="mt-4 space-y-1">
          {product.variants.length === 0 ? (
            <p className="text-sm text-muted">No sizes yet. Add one below.</p>
          ) : (
            product.variants.map((variant) => (
              <div
                key={variant.id}
                className="grid grid-cols-[72px_minmax(0,1fr)_96px_auto_auto] items-center gap-2 border-b border-ink/5 py-2"
              >
                <form action={saveVariant} className="contents">
                  <input type="hidden" name="productId" value={product.id} />
                  <input
                    name="size"
                    type="number"
                    step="0.5"
                    min={1}
                    max={20}
                    defaultValue={variant.size}
                    aria-label="Size"
                    className="tabular rounded-lg border border-ink/15 bg-white px-2 py-1.5 text-sm"
                  />
                  <input
                    name="sku"
                    defaultValue={variant.sku}
                    aria-label="SKU"
                    className="rounded-lg border border-ink/15 bg-white px-2 py-1.5 font-mono text-xs"
                  />
                  <input
                    name="stock"
                    type="number"
                    min={0}
                    defaultValue={variant.stock}
                    aria-label="Stock"
                    className="tabular rounded-lg border border-ink/15 bg-white px-2 py-1.5 text-sm"
                  />
                  <button type="submit" className="rounded-full border border-ink/15 px-3 py-1.5 text-xs font-semibold">
                    Save
                  </button>
                </form>

                <form action={deleteVariant}>
                  <input type="hidden" name="variantId" value={variant.id} />
                  <input type="hidden" name="productId" value={product.id} />
                  <ConfirmSubmit
                    message={`Remove size ${formatSize(variant.size)}? It also leaves any shopper's bag.`}
                    className="text-xs text-muted underline underline-offset-4 hover:text-red-700"
                  >
                    Remove
                  </ConfirmSubmit>
                </form>
              </div>
            ))
          )}
        </div>

        {/* A blank row, for a size that isn't in the list yet. */}
        <form
          action={saveVariant}
          className="mt-4 flex flex-wrap items-end gap-2 border-t border-ink/10 pt-4"
        >
          <input type="hidden" name="productId" value={product.id} />
          <label className="block">
            <span className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">Size</span>
            <input
              name="size"
              type="number"
              step="0.5"
              min={1}
              max={20}
              required
              placeholder="11"
              className="tabular mt-1 w-24 rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">
              SKU (optional)
            </span>
            <input
              name="sku"
              placeholder="auto"
              className="mt-1 w-56 rounded-lg border border-ink/15 bg-white px-3 py-2 font-mono text-xs"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">Stock</span>
            <input
              name="stock"
              type="number"
              min={0}
              defaultValue={10}
              required
              className="tabular mt-1 w-24 rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            />
          </label>
          <button type="submit" className="rounded-full bg-ink px-5 py-2.5 text-xs font-bold text-paper">
            Add / update size
          </button>
        </form>
      </section>

      {/* --- Images --------------------------------------------------------- */}
      <section className="rounded-2xl border border-ink/10 p-5">
        <h3 className="text-sm font-bold">Gallery</h3>
        <p className="mt-1 text-xs text-muted">
          The main image above is what cards and the product page show. Extra images are kept here
          for the gallery; they can be an https URL or a key under /public/images.
        </p>

        <ul className="mt-4 space-y-2">
          {product.images.map((image) => (
            <li key={image.id} className="flex items-center gap-3">
              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-paper-dim">
                <Image src={imageUrl(image.imageKey)} alt={image.alt} fill sizes="48px" className="object-cover" />
              </div>
              <span className="min-w-0 flex-1 truncate font-mono text-xs">{image.imageKey}</span>
              <span className="hidden truncate text-xs text-muted sm:block">{image.alt}</span>
              <form action={removeProductImage}>
                <input type="hidden" name="imageId" value={image.id} />
                <input type="hidden" name="productId" value={product.id} />
                <ConfirmSubmit
                  message="Remove this image from the gallery?"
                  className="text-xs text-muted underline underline-offset-4 hover:text-red-700"
                >
                  Remove
                </ConfirmSubmit>
              </form>
            </li>
          ))}
        </ul>

        <form action={addProductImage} className="mt-4 flex flex-wrap items-end gap-2 border-t border-ink/10 pt-4">
          <input type="hidden" name="productId" value={product.id} />
          <label className="min-w-56 flex-1">
            <span className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">
              Image URL or key
            </span>
            <input
              name="imageKey"
              placeholder="https://… or products/aero-runner-1.jpg"
              required
              className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            />
          </label>
          <label className="w-48">
            <span className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">
              Alt text
            </span>
            <input
              name="alt"
              placeholder="Optional"
              className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            />
          </label>
          <button type="submit" className="rounded-full bg-ink px-5 py-2.5 text-xs font-bold text-paper">
            Add image
          </button>
        </form>
      </section>

      {/* --- Danger zone ---------------------------------------------------- */}
      <section className="rounded-2xl border border-red-200 bg-red-50/60 p-5">
        <h3 className="text-sm font-bold text-red-800">Delete product</h3>
        <p className="mt-1 text-xs text-red-700">
          Removes the product, its sizes, its images and any cart lines pointing at it. Orders
          already placed keep their snapshot.
        </p>
        <form action={deleteProduct} className="mt-3">
          <input type="hidden" name="productId" value={product.id} />
          <ConfirmSubmit
            message={`Delete ${product.name} permanently?`}
            className="rounded-full bg-red-700 px-5 py-2.5 text-xs font-bold text-white"
          >
            Delete this product
          </ConfirmSubmit>
        </form>
      </section>
    </div>
  );
}
