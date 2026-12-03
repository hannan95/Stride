import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { listFeaturedProducts, listCategories } from "@/modules/catalog";
import { site } from "@/shared/site";
import { imageUrl } from "@/shared/storage";
import { ProductCard, ProductCardSkeleton } from "@/shared/ui/product-card";

/**
 * Home page — static shell + dynamic holes.
 *
 * `cacheComponents` is on, so the hero and headings are prerendered once and the
 * product rows stream in behind <Suspense>. That is PPR: the page is delivered
 * as HTML immediately, and the parts that need Postgres fill in after.
 */

// The title and description come from the root layout; the home page only needs
// to name itself as the canonical entry point of the shop.
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function HomePage() {
  // Categories are tiny and change rarely; awaiting here keeps them in the
  // static shell rather than adding a second loading state.
  const categories = await listCategories();

  return (
    <>
      <section className="relative isolate overflow-hidden bg-ink text-paper">
        <Image
          src={imageUrl("hero.jpg")}
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover opacity-45"
        />
        <div className="relative mx-auto max-w-6xl px-5 py-24 sm:py-32">
          <p className="text-xs font-semibold tracking-[0.3em] text-volt uppercase">
            New season · Just landed
          </p>
          <h1 className="mt-5 max-w-2xl text-4xl leading-[1.05] font-black tracking-tight sm:text-6xl">
            {site.tagline}
          </h1>
          <p className="mt-5 max-w-md text-sm leading-relaxed text-paper/70">
            Eight silhouettes, ten sizes each, made in small runs. Find the one that fits the
            way you actually move.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/products"
              className="rounded-full bg-volt px-6 py-3 text-sm font-bold text-ink transition-transform hover:-translate-y-0.5"
            >
              Shop all shoes
            </Link>
            <Link
              href="/products?category=trail"
              className="rounded-full border border-paper/30 px-6 py-3 text-sm font-semibold text-paper transition-colors hover:border-paper"
            >
              Trail collection
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-6">
        <ul className="flex flex-wrap gap-x-6 gap-y-2 border-b border-ink/10 pb-6">
          {categories.map((category) => (
            <li key={category.id}>
              <Link
                href={`/products?category=${category.slug}`}
                className="text-sm font-medium text-ink/60 transition-colors hover:text-ink"
              >
                {category.name}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-6xl px-5 pt-10">
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-2xl font-black tracking-tight sm:text-3xl">Featured</h2>
          <Link href="/products" className="text-sm font-semibold underline underline-offset-4">
            View all
          </Link>
        </div>

        <Suspense fallback={<FeaturedSkeleton />}>
          <FeaturedGrid />
        </Suspense>
      </section>

      <section className="mx-auto mt-20 max-w-6xl px-5">
        <div className="grid gap-6 rounded-3xl bg-paper-dim px-8 py-10 sm:grid-cols-3">
          <Value title="All sales final" body="No returns or exchanges — check your size before you order." />
          <Value title="Ten sizes" body="US 7 to 12, half sizes included." />
          <Value title="Small runs" body="Restocks are announced, not guaranteed." />
        </div>
      </section>
    </>
  );
}

async function FeaturedGrid() {
  const products = await listFeaturedProducts(3);

  if (products.length === 0) {
    return (
      <p className="mt-6 rounded-2xl border border-ink/10 px-5 py-10 text-sm text-muted">
        No products yet. Run <code className="font-mono">bun run db:seed</code>.
      </p>
    );
  }

  return (
    <div className="mt-6 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-3">
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}

function FeaturedSkeleton() {
  return (
    <div className="mt-6 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-3">
      <ProductCardSkeleton />
      <ProductCardSkeleton />
      <ProductCardSkeleton />
    </div>
  );
}

function Value({ title, body }: { title: string; body: string }) {
  return (
    <div>
      <p className="text-sm font-bold">{title}</p>
      <p className="mt-1 text-sm text-muted">{body}</p>
    </div>
  );
}
