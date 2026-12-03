import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { listProducts } from "@/modules/catalog";
import { noIndex } from "@/shared/seo";
import { site } from "@/shared/site";
import { ProductCard, ProductCardSkeleton } from "@/shared/ui/product-card";

/**
 * PLP — product listing.
 *
 * Filters live in the URL (`?category=running&size=9`), which makes every
 * filtered view linkable, shareable and back-button friendly. `searchParams` is
 * a dynamic value, so the part of the page that reads it sits inside <Suspense>
 * while the heading renders from the static shell.
 */

interface PageProps {
  searchParams: Promise<{ category?: string; size?: string; q?: string }>;
}

/**
 * Filters live in the query string, which is good for shoppers and dangerous
 * for search: `?size=9`, `?q=run` and every combination of them would otherwise
 * be a separate page competing with the real ones. So the category views get a
 * canonical of their own and the rest are marked noindex. One PLP still,
 * without a pile of thin duplicates behind it.
 */
export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const params = await searchParams;
  const category = typeof params.category === "string" ? params.category : undefined;
  const label = category ? category.charAt(0).toUpperCase() + category.slice(1) : "All shoes";
  const filtered = Boolean(params.size || params.q);

  return {
    title: label,
    description: category
      ? `${label} sneakers from ${site.name} — small runs, US 7 to 12, half sizes included.`
      : site.description,
    alternates: { canonical: category ? `/products?category=${category}` : "/products" },
    robots: filtered ? noIndex : undefined,
  };
}

export default function ProductsPage({ searchParams }: PageProps) {
  return (
    <div className="mx-auto max-w-6xl px-5 py-12">
      <Suspense fallback={<ListSkeleton />}>
        <ProductResults searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ProductResults({ searchParams }: PageProps) {
  const params = await searchParams;
  const size = params.size ? Number(params.size) : undefined;

  const products = await listProducts({
    category: params.category,
    search: params.q,
    sizes: size !== undefined && Number.isFinite(size) ? [size] : undefined,
  });

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ink/10 pb-6">
        <div>
          <h1 className="text-3xl font-black tracking-tight capitalize">
            {params.category ?? "All shoes"}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {products.length} {products.length === 1 ? "style" : "styles"}
            {params.q ? ` matching “${params.q}”` : ""}
          </p>
        </div>
        <Link href="/products" className="text-sm font-semibold underline underline-offset-4">
          Clear filters
        </Link>
      </div>

      {products.length === 0 ? (
        <p className="mt-10 rounded-2xl border border-ink/10 px-5 py-12 text-center text-sm text-muted">
          Nothing matches those filters yet.
        </p>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
      {Array.from({ length: 8 }).map((_, index) => (
        <ProductCardSkeleton key={index} />
      ))}
    </div>
  );
}
