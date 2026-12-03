import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getProductBySlug } from "@/modules/catalog";
import { absoluteUrl, noIndex, productJsonLd } from "@/shared/seo";
import { formatPrice, formatSize, site } from "@/shared/site";
import { imageUrl } from "@/shared/storage";
import { AddToBag } from "./add-to-bag";

/**
 * PDP — product detail.
 *
 * The route param is dynamic, so the page renders a Suspense boundary and lets
 * the product stream in. Stock belongs in this stream rather than the static
 * shell: it is the one thing on the page that changes while you look at it.
 */

interface PageProps {
  params: Promise<{ slug: string }>;
}

/**
 * Per-shoe metadata. The description is written for a search result rather than
 * copied whole: roughly 155 characters, with the colourway in it, because "the
 * Apex Trainer in Bone/Volt" is how someone actually searches for a shoe.
 *
 * The preview image is the shoe's own photograph — a product card that shows the
 * product gets clicked far more often than a generic brand banner.
 */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product) {
    return { title: "Shoe not found", robots: noIndex };
  }

  const description = `${product.name}${product.colorway ? ` in ${product.colorway}` : ""} — ${product.description}`.slice(
    0,
    155,
  );
  const image = absoluteUrl(imageUrl(product.imageKey));
  const title = `${product.name}${product.colorway ? ` — ${product.colorway}` : ""}`;

  return {
    title,
    description,
    alternates: { canonical: `/products/${product.slug}` },
    openGraph: {
      type: "website",
      title: `${title} — ${site.name}`,
      description,
      url: `/products/${product.slug}`,
      images: [{ url: image, alt: `${product.name} in ${product.colorway}` }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} — ${site.name}`,
      description,
      images: [image],
    },
  };
}

export default function ProductPage({ params }: PageProps) {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <Suspense fallback={<ProductSkeleton />}>
        <ProductDetail params={params} />
      </Suspense>
    </div>
  );
}

async function ProductDetail({ params }: PageProps) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product) notFound();

  const onSale = product.compareAtCents !== null && product.compareAtCents > product.priceCents;
  const sizes = product.variants.map((variant) => ({
    id: variant.id,
    size: formatSize(variant.size),
    stock: variant.stock,
  }));

  return (
    <div>
      {/* Structured data: lets a result carry the price and stock state. It is
          generated from the same row the page renders, so it cannot claim
          something the shopper does not see. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: productJsonLd(product) }}
      />

      <nav className="mb-6 flex items-center gap-2 text-xs text-muted">
        <Link href="/" className="hover:text-ink">
          Home
        </Link>
        <span>/</span>
        <Link href={`/products?category=${product.categorySlug}`} className="hover:text-ink">
          {product.categoryName}
        </Link>
        <span>/</span>
        <span className="text-ink">{product.name}</span>
      </nav>

      <div className="grid gap-10 lg:grid-cols-2">
        <div className="relative aspect-4/5 overflow-hidden rounded-3xl bg-paper-dim">
          <Image
            src={imageUrl(product.imageKey)}
            alt={`${product.name} in ${product.colorway}`}
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 560px"
            className="object-cover"
          />
          {onSale ? (
            <span className="absolute top-4 left-4 rounded-full bg-volt px-3 py-1 text-xs font-bold uppercase">
              Sale
            </span>
          ) : null}
        </div>

        <div>
          <p className="text-xs font-semibold tracking-[0.2em] text-muted uppercase">
            {product.categoryName}
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">{product.name}</h1>
          <p className="mt-1 text-sm text-muted">{product.colorway}</p>

          <div className="mt-4 flex items-baseline gap-3">
            <span className="tabular text-2xl font-semibold">{formatPrice(product.priceCents)}</span>
            {onSale && product.compareAtCents !== null ? (
              <span className="tabular text-sm text-muted line-through">
                {formatPrice(product.compareAtCents)}
              </span>
            ) : null}
          </div>

          <p className="mt-6 text-sm leading-relaxed text-ink/75">{product.description}</p>

          <AddToBag
            variants={sizes}
            productName={product.name}
            totalStock={product.totalStock}
          />

          <dl className="mt-10 grid grid-cols-2 gap-4 border-t border-ink/10 pt-6 text-xs text-muted">
            <div>
              <dt className="font-semibold text-ink">All sales final</dt>
              <dd>No returns or exchanges.</dd>
            </div>
            <div>
              <dt className="font-semibold text-ink">Shipping</dt>
              <dd>Free over $100.</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}

function ProductSkeleton() {
  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <div className="aspect-4/5 animate-pulse rounded-3xl bg-paper-dim" />
      <div className="space-y-3">
        <div className="h-3 w-24 animate-pulse rounded bg-paper-dim" />
        <div className="h-9 w-2/3 animate-pulse rounded bg-paper-dim" />
        <div className="h-4 w-1/3 animate-pulse rounded bg-paper-dim" />
        <div className="h-24 w-full animate-pulse rounded bg-paper-dim" />
      </div>
    </div>
  );
}
