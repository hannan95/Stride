import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { getCartView } from "@/modules/cart";
import { noIndex } from "@/shared/seo";
import { removeCartItemAction, stepCartQuantity } from "@/modules/cart/actions";
import { formatPrice } from "@/shared/site";
import { imageUrl } from "@/shared/storage";

/**
 * Cart page.
 *
 * The quantity steppers and the remove button are plain <form>s posting to
 * Server Actions — no client-side state, no optimistic UI, and the page still
 * works without JavaScript. Reading the cart cookie makes this dynamic, so the
 * whole body lives behind <Suspense>.
 */

// One shopper's bag is not a search result.
export const metadata = { title: "Your bag", robots: noIndex };

export default function CartPage() {
  return (
    <div className="mx-auto max-w-5xl px-5 py-12">
      <h1 className="text-3xl font-black tracking-tight">Your bag</h1>
      <Suspense fallback={<p className="mt-8 text-sm text-muted">Loading your bag…</p>}>
        <CartContents />
      </Suspense>
    </div>
  );
}

async function CartContents() {
  const cart = await getCartView();

  if (cart.lines.length === 0) {
    return (
      <div className="mt-8 rounded-3xl border border-ink/10 px-6 py-16 text-center">
        <p className="text-sm text-muted">Your bag is empty.</p>
        <Link
          href="/products"
          className="mt-5 inline-block rounded-full bg-ink px-6 py-3 text-sm font-bold text-paper"
        >
          Browse shoes
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_320px]">
      <ul className="divide-y divide-ink/10 border-y border-ink/10">
        {cart.lines.map((line) => (
          <li key={line.itemId} className="flex gap-4 py-5">
            <Link
              href={`/products/${line.productSlug}`}
              className="relative h-24 w-20 shrink-0 overflow-hidden rounded-xl bg-paper-dim"
            >
              <Image
                src={imageUrl(line.imageKey)}
                alt={line.productName}
                fill
                sizes="80px"
                className="object-cover"
              />
            </Link>

            <div className="flex flex-1 flex-wrap items-start justify-between gap-3">
              <div>
                <Link href={`/products/${line.productSlug}`} className="text-sm font-semibold">
                  {line.productName}
                </Link>
                <p className="mt-1 text-xs text-muted">
                  Size {line.size} · {line.sku}
                </p>

                <div className="mt-3 flex items-center gap-2">
                  <QuantityButton
                    itemId={line.itemId}
                    quantity={line.quantity - 1}
                    label="−"
                    disabled={line.quantity <= 1}
                  />
                  <span className="tabular w-8 text-center text-sm font-semibold">
                    {line.quantity}
                  </span>
                  <QuantityButton
                    itemId={line.itemId}
                    quantity={line.quantity + 1}
                    label="+"
                    disabled={line.quantity >= line.stock}
                  />
                  {line.quantity >= line.stock ? (
                    <span className="text-xs text-muted">Max stock</span>
                  ) : null}
                </div>

                <form action={removeCartItemAction} className="mt-3">
                  <input type="hidden" name="itemId" value={line.itemId} />
                  <button
                    type="submit"
                    className="text-xs text-muted underline underline-offset-4 hover:text-ink"
                  >
                    Remove
                  </button>
                </form>
              </div>

              <p className="tabular text-sm font-semibold">{formatPrice(line.lineTotalCents)}</p>
            </div>
          </li>
        ))}
      </ul>

      <aside className="h-fit rounded-2xl bg-paper-dim p-6">
        <h2 className="text-sm font-bold">Order summary</h2>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted">Subtotal</dt>
            <dd className="tabular">{formatPrice(cart.subtotalCents)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted">Shipping</dt>
            <dd className="tabular">
              {cart.shippingCents === 0 ? "Free" : formatPrice(cart.shippingCents)}
            </dd>
          </div>
          <div className="flex justify-between border-t border-ink/10 pt-3 text-base font-bold">
            <dt>Total</dt>
            <dd className="tabular">{formatPrice(cart.totalCents)}</dd>
          </div>
        </dl>

        <Link
          href="/checkout"
          className="mt-6 block w-full rounded-full bg-ink px-6 py-3 text-center text-sm font-bold text-paper transition-opacity hover:opacity-85"
        >
          Checkout
        </Link>
        <p className="mt-3 text-center text-xs text-muted">
          {cart.itemCount} {cart.itemCount === 1 ? "item" : "items"} · all sales final
        </p>
      </aside>
    </div>
  );
}

function QuantityButton({
  itemId,
  quantity,
  label,
  disabled,
}: {
  itemId: string;
  quantity: number;
  label: string;
  disabled: boolean;
}) {
  return (
    <form action={stepCartQuantity}>
      <input type="hidden" name="itemId" value={itemId} />
      <input type="hidden" name="quantity" value={quantity} />
      <button
        type="submit"
        disabled={disabled}
        aria-label={label === "+" ? "Increase quantity" : "Decrease quantity"}
        className="h-8 w-8 rounded-full border border-ink/15 text-sm font-bold disabled:opacity-30"
      >
        {label}
      </button>
    </form>
  );
}
