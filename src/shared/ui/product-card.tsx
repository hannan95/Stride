import Image from "next/image";
import Link from "next/link";
import type { ProductCard as ProductCardData } from "@/modules/catalog";
import { formatPrice } from "@/shared/site";
import { imageUrl } from "@/shared/storage";

/**
 * Shared / ui / product-card
 * --------------------------
 * Presentational only — it receives already-shaped data and renders it. No
 * queries here, so it can be used from a cached page, a dynamic one, or later a
 * client-side filter without changes.
 */
export function ProductCard({ product }: { product: ProductCardData }) {
  const onSale =
    product.compareAtCents !== null && product.compareAtCents > product.priceCents;

  return (
    <Link href={`/products/${product.slug}`} className="group block">
      <div className="relative overflow-hidden rounded-2xl bg-paper-dim">
        <div className="relative aspect-4/5">
          <Image
            src={imageUrl(product.imageKey)}
            alt={`${product.name} in ${product.colorway}`}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 300px"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
          />
        </div>

        <div className="absolute top-3 left-3 flex gap-2">
          {onSale ? (
            <span className="rounded-full bg-volt px-2.5 py-1 text-[11px] font-bold tracking-wide text-ink uppercase">
              Sale
            </span>
          ) : null}
          {!product.inStock ? (
            <span className="rounded-full bg-ink px-2.5 py-1 text-[11px] font-bold tracking-wide text-paper uppercase">
              Sold out
            </span>
          ) : null}
        </div>
      </div>

      <div className="mt-3 flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">{product.name}</p>
          <p className="text-xs text-muted">
            {product.colorway || product.categoryName}
          </p>
        </div>
        <div className="text-right">
          <p className="tabular text-sm font-semibold">{formatPrice(product.priceCents)}</p>
          {onSale && product.compareAtCents !== null ? (
            <p className="tabular text-xs text-muted line-through">
              {formatPrice(product.compareAtCents)}
            </p>
          ) : null}
        </div>
      </div>
    </Link>
  );
}

/** Matches the card's footprint so the grid doesn't jump while data streams in. */
export function ProductCardSkeleton() {
  return (
    <div>
      <div className="aspect-4/5 animate-pulse rounded-2xl bg-paper-dim" />
      <div className="mt-3 h-4 w-2/3 animate-pulse rounded bg-paper-dim" />
      <div className="mt-2 h-3 w-1/3 animate-pulse rounded bg-paper-dim" />
    </div>
  );
}
