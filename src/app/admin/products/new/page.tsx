import Link from "next/link";
import { Suspense } from "react";
import { listCategories } from "@/modules/catalog";
import { createProduct } from "@/modules/catalog/admin-actions";
import { ErrorNote, ProductFields } from "../../product-fields";

export const metadata = { title: "New product" };

interface PageProps {
  searchParams: Promise<{ error?: string }>;
}

export default function NewProductPage({ searchParams }: PageProps) {
  return (
    <div>
      <Link href="/admin/products" className="text-xs font-semibold text-muted underline underline-offset-4">
        ← All products
      </Link>
      <h2 className="mt-2 text-xl font-black tracking-tight">New product</h2>

      <Suspense fallback={<p className="mt-6 text-sm text-muted">Loading the form…</p>}>
        <NewProductForm searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewProductForm({ searchParams }: PageProps) {
  const params = await searchParams;
  const categories = await listCategories();

  return (
    <form
      action={createProduct}
      className="mt-6 max-w-2xl space-y-6 rounded-2xl border border-ink/10 p-5"
    >
      <ErrorNote message={params.error} />

      <ProductFields categories={categories} />

      <fieldset className="space-y-4 border-t border-ink/10 pt-5">
        <legend className="text-sm font-bold">Sizes and opening stock</legend>
        <p className="text-xs text-muted">
          One size per entry, separated by commas. Each size starts with the same stock; edit
          individual sizes afterwards on the product page.
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-semibold tracking-[0.12em] text-muted uppercase">
              Sizes
            </span>
            <input
              name="sizes"
              defaultValue="7, 7.5, 8, 8.5, 9, 9.5, 10, 10.5, 11, 12"
              required
              className="mt-1 w-full rounded-xl border border-ink/15 bg-white px-4 py-3 text-sm outline-none focus:border-ink"
            />
          </label>

          <label className="block">
            <span className="text-xs font-semibold tracking-[0.12em] text-muted uppercase">
              Stock per size
            </span>
            <input
              name="stock"
              type="number"
              min={0}
              defaultValue={10}
              required
              className="tabular mt-1 w-full rounded-xl border border-ink/15 bg-white px-4 py-3 text-sm outline-none focus:border-ink"
            />
          </label>
        </div>
      </fieldset>

      <button
        type="submit"
        className="w-full rounded-full bg-ink px-6 py-3.5 text-sm font-bold text-paper"
      >
        Create product
      </button>
    </form>
  );
}
