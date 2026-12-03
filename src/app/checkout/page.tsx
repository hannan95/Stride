import Link from "next/link";
import { Suspense } from "react";
import { getCurrentSession } from "@/modules/auth";
import { getCartView } from "@/modules/cart";
import { stripeEnabled } from "@/shared/env";
import { noIndex } from "@/shared/seo";
import { formatPrice } from "@/shared/site";
import { CheckoutForm } from "./checkout-form";

/**
 * Checkout — address first, payment second.
 *
 * The bag is read server-side and the shopper is sent back to it when it is
 * empty. Nothing on this page is a source of truth for money: the summary is a
 * preview, and the order is priced again inside the checkout transaction.
 */

// Checkout holds a shopper's address and is useless to anyone else.
export const metadata = { title: "Checkout", robots: noIndex };

export default function CheckoutPage() {
  return (
    <div className="mx-auto max-w-5xl px-5 py-12">
      <h1 className="text-3xl font-black tracking-tight">Checkout</h1>
      <Suspense fallback={<p className="mt-8 text-sm text-muted">Loading your bag…</p>}>
        <CheckoutContents />
      </Suspense>
    </div>
  );
}

async function CheckoutContents() {
  const [cart, session] = await Promise.all([getCartView(), getCurrentSession()]);

  if (cart.lines.length === 0) {
    return (
      <div className="mt-8 rounded-3xl border border-ink/10 px-6 py-16 text-center">
        <p className="text-sm text-muted">There is nothing to check out yet.</p>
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
      <section>
        <h2 className="text-sm font-bold">Delivery details</h2>
        <p className="mt-1 mb-5 text-xs text-muted">
          {session ? "Pre-filled from your account. Edit anything that has changed." : "Guest checkout — no account needed to order."}
        </p>
        <CheckoutForm
          defaultEmail={session?.user.email ?? ""}
          defaultName={session?.user.name ?? ""}
          paymentsReady={stripeEnabled}
        />
      </section>

      <aside className="h-fit rounded-2xl bg-paper-dim p-6">
        <h2 className="text-sm font-bold">Your bag</h2>

        <ul className="mt-4 space-y-3 text-sm">
          {cart.lines.map((line) => (
            <li key={line.itemId} className="flex justify-between gap-3">
              <div>
                <p className="font-medium">{line.productName}</p>
                <p className="text-xs text-muted">
                  Size {line.size} · {line.quantity} × {formatPrice(line.unitPriceCents)}
                </p>
              </div>
              <p className="tabular shrink-0 font-semibold">{formatPrice(line.lineTotalCents)}</p>
            </li>
          ))}
        </ul>

        <dl className="mt-5 space-y-2 border-t border-ink/10 pt-4 text-sm">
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

        <p className="mt-4 text-xs leading-relaxed text-muted">
          Sizes are reserved when you continue, then released if the payment isn&apos;t completed.
          All sales are final — see the{" "}
          <Link href="/refund-policy" className="underline underline-offset-4">
            refund policy
          </Link>
          .
        </p>

        <Link href="/cart" className="mt-4 inline-block text-xs text-muted underline underline-offset-4">
          Back to bag
        </Link>
      </aside>
    </div>
  );
}
