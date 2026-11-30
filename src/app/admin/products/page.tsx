import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { listProducts } from "@/modules/catalog";
import { deleteProduct } from "@/modules/catalog/admin-actions";
import { formatPrice } from "@/shared/site";
import { imageUrl } from "@/shared/storage";
import { ConfirmSubmit } from "../confirm-submit";
import { ErrorNote } from "../product-fields";

export const metadata = { title: "Products" };

interface PageProps {
  searchParams: Promise<{ error?: string; deleted?: string }>;
}

export default function AdminProductsPage({ searchParams }: PageProps) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-black tracking-tight">Products</h2>
        <Link
          href="/admin/products/new"
          className="rounded-full bg-ink px-5 py-2.5 text-sm font-bold text-paper"
        >
          New product
        </Link>
      </div>

      <Suspense fallback={<p className="mt-6 text-sm text-muted">Loading products…</p>}>
        <ProductTable searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ProductTable({ searchParams }: PageProps) {
  const params = await searchParams;
  const products = await listProducts();

  return (
    <div className="mt-6 space-y-4">
      <ErrorNote message={params.error} />
      {params.deleted ? (
        <p className="rounded-xl bg-volt/30 px-4 py-3 text-sm font-medium" role="status">
          Product deleted.
        </p>
      ) : null}

      {products.length === 0 ? (
        <p className="rounded-2xl border border-ink/10 px-5 py-12 text-center text-sm text-muted">
          No products yet. Add the first one.
        </p>
      ) : (
        <ul className="divide-y divide-ink/10 border-y border-ink/10">
          {products.map((product) => (
            <li key={product.id} className="flex flex-wrap items-center gap-4 py-4">
              <div className="relative h-16 w-14 shrink-0 overflow-hidden rounded-lg bg-paper-dim">
                <Image
                  src={imageUrl(product.imageKey)}
                  alt=""
                  fill
                  sizes="56px"
                  className="object-cover"
                />
              </div>

              <div className="min-w-40 flex-1">
                <Link
                  href={`/admin/products/${product.id}`}
                  className="text-sm font-semibold underline-offset-4 hover:underline"
                >
                  {product.name}
                </Link>
                <p className="text-xs text-muted">
                  {product.categoryName} · /{product.slug}
                  {product.isFeatured ? " · featured" : ""}
                </p>
              </div>

              <div className="tabular w-20 text-sm font-semibold">
                {formatPrice(product.priceCents)}
              </div>

              <div className="w-24 text-xs">
                {product.totalStock === 0 ? (
                  <span className="font-semibold text-red-700">Sold out</span>
                ) : (
                  <span className="text-muted">{product.totalStock} in stock</span>
                )}
              </div>

              <div className="flex items-center gap-3 text-xs font-semibold">
                <Link
                  href={`/admin/products/${product.id}`}
                  className="rounded-full border border-ink/15 px-4 py-2"
                >
                  Edit
                </Link>
                <form action={deleteProduct}>
                  <input type="hidden" name="productId" value={product.id} />
                  <ConfirmSubmit
                    message={`Delete ${product.name}? Its sizes, images and any cart lines pointing at it go too. Past orders keep their snapshot.`}
                    className="text-muted underline underline-offset-4 hover:text-red-700"
                  >
                    Delete
                  </ConfirmSubmit>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
