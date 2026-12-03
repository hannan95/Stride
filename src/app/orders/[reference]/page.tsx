import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getOrderByReference, statusFromQuery } from "@/modules/orders";
import { payPendingOrder } from "@/modules/orders/checkout-actions";
import { stripeEnabled } from "@/shared/env";
import { noIndex } from "@/shared/seo";
import { formatPrice } from "@/shared/site";
import { imageUrl } from "@/shared/storage";

/**
 * Order confirmation.
 *
 * Reached two ways: straight after checkout (when no payment provider is
 * configured) and as Stripe's `success_url`. It is also the page a shopper can
 * bookmark, so it must stand on its own.
 *
 * `?payment=...` only changes the wording of the banner — never the status.
 * The status shown is the one in Postgres, which only the signed webhook moves.
 */

// An order page names a shopper's address and items. It is reachable by anyone
// holding the reference and must never be indexed.
export const metadata = { title: "Your order", robots: noIndex };

interface PageProps {
  params: Promise<{ reference: string }>;
  searchParams: Promise<{ payment?: string }>;
}

export default function OrderPage({ params, searchParams }: PageProps) {
  return (
    <div className="mx-auto max-w-3xl px-5 py-12">
      <Suspense fallback={<p className="text-sm text-muted">Looking up your order…</p>}>
        <OrderContents params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function OrderContents({ params, searchParams }: PageProps) {
  const [{ reference }, query] = await Promise.all([params, searchParams]);

  const order = await getOrderByReference(reference.toUpperCase());
  if (!order) notFound();

  const note = statusFromQuery(order, typeof query.payment === "string" ? query.payment : null);

  return (
    <div>
      <p className="text-xs font-semibold tracking-[0.2em] text-muted uppercase">
        {order.status === "paid" || order.status === "fulfilled" ? "Order confirmed" : "Order summary"}
      </p>
      <h1 className="mt-2 font-mono text-3xl font-black tracking-tight">{order.reference}</h1>
      <p className="mt-1 text-sm text-muted">
        Placed {new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(order.createdAt)} ·{" "}
        {order.email}
      </p>

      <div className={`mt-6 rounded-2xl px-5 py-4 ${note.tone}`}>
        <p className="text-sm font-bold">{note.title}</p>
        <p className="mt-1 text-sm">{note.body}</p>
        {order.status === "pending_payment" && stripeEnabled ? (
          <form action={payPendingOrder} className="mt-3">
            <input type="hidden" name="reference" value={order.reference} />
            <button
              type="submit"
              className="rounded-full bg-ink px-5 py-2.5 text-sm font-bold text-paper"
            >
              Pay for this order
            </button>
          </form>
        ) : null}
      </div>

      <section className="mt-8 rounded-2xl border border-ink/10 p-5">
        <h2 className="text-sm font-bold">Items</h2>

        <ul className="mt-4 divide-y divide-ink/10 border-y border-ink/10">
          {order.items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 py-3">
              <div className="relative h-16 w-14 shrink-0 overflow-hidden rounded-lg bg-paper-dim">
                <Image
                  src={imageUrl(item.imageKey)}
                  alt={item.productName}
                  fill
                  sizes="56px"
                  className="object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <Link
                  href={`/products/${item.productSlug}`}
                  className="truncate text-sm font-semibold underline-offset-4 hover:underline"
                >
                  {item.productName}
                </Link>
                <p className="text-xs text-muted">
                  Size {item.size} · {item.quantity} × {formatPrice(item.unitPriceCents)}
                </p>
              </div>
              <p className="tabular text-sm font-semibold">{formatPrice(item.lineTotalCents)}</p>
            </li>
          ))}
        </ul>

        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted">Subtotal</dt>
            <dd className="tabular">{formatPrice(order.subtotalCents)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted">Shipping</dt>
            <dd className="tabular">
              {order.shippingCents === 0 ? "Free" : formatPrice(order.shippingCents)}
            </dd>
          </div>
          <div className="flex justify-between border-t border-ink/10 pt-2 text-base font-bold">
            <dt>Total</dt>
            <dd className="tabular">{formatPrice(order.totalCents)}</dd>
          </div>
        </dl>
      </section>

      <section className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
        <div className="rounded-2xl border border-ink/10 p-5">
          <h2 className="font-bold">Delivering to</h2>
          <address className="mt-2 space-y-0.5 text-muted not-italic">
            <p>{order.shippingName}</p>
            <p>{order.shippingLine1}</p>
            {order.shippingLine2 ? <p>{order.shippingLine2}</p> : null}
            <p>
              {order.shippingCity} {order.shippingPostalCode}
            </p>
            <p>{order.shippingCountry}</p>
          </address>
        </div>

        <div className="rounded-2xl border border-ink/10 p-5">
          <h2 className="font-bold">Keep this link</h2>
          <p className="mt-2 text-muted">
            This page is your receipt. Bookmark it or copy the reference{" "}
            <span className="font-mono text-ink">{order.reference}</span> — it is how you come back
            to this order.
          </p>
        </div>
      </section>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href="/products"
          className="rounded-full bg-ink px-5 py-3 text-sm font-bold text-paper"
        >
          Keep shopping
        </Link>
        <Link
          href="/account"
          className="rounded-full border border-ink/15 px-5 py-3 text-sm font-semibold"
        >
          Your account
        </Link>
      </div>
    </div>
  );
}
