import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { getOrderById, ORDER_STATUSES, orderStatusLabel } from "@/modules/orders";
import { updateOrderStatus } from "@/modules/orders/actions";
import { formatPrice, formatSize } from "@/shared/site";
import { imageUrl } from "@/shared/storage";
import { formatDate } from "../../format";
import { ErrorNote, SavedNote } from "../../product-fields";
import { StatusBadge } from "../status-badge";

export const metadata = { title: "Order" };

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
}

export default function AdminOrderPage({ params, searchParams }: PageProps) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading order…</p>}>
      <OrderDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function OrderDetail({ params, searchParams }: PageProps) {
  const { id } = await params;
  const query = await searchParams;

  if (!z.uuid().safeParse(id).success) notFound();

  const order = await getOrderById(id);
  if (!order) notFound();

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/admin/orders"
            className="text-xs font-semibold text-muted underline underline-offset-4"
          >
            ← All orders
          </Link>
          <h2 className="mt-2 font-mono text-xl font-black tracking-tight">{order.reference}</h2>
          <p className="text-xs text-muted">
            Placed {formatDate(order.createdAt)} · {order.email}
          </p>
        </div>
        <StatusBadge status={order.status} />
      </div>

      <ErrorNote message={query.error} />
      <SavedNote show={query.saved === "1"} />

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <section className="rounded-2xl border border-ink/10 p-5">
          <h3 className="text-sm font-bold">Items</h3>

          <ul className="mt-4 divide-y divide-ink/10 border-y border-ink/10">
            {order.items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-3">
                <div className="relative h-14 w-12 shrink-0 overflow-hidden rounded-lg bg-paper-dim">
                  <Image
                    src={imageUrl(item.imageKey)}
                    alt={item.productName}
                    fill
                    sizes="48px"
                    className="object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{item.productName}</p>
                  <p className="text-xs text-muted">
                    Size {formatSize(Number(item.size))} · {item.quantity} ×{" "}
                    {formatPrice(item.unitPriceCents)}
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

        <aside className="space-y-6">
          <section className="rounded-2xl bg-paper-dim p-5">
            <h3 className="text-sm font-bold">Update status</h3>
            <form action={updateOrderStatus} className="mt-3 space-y-3">
              <input type="hidden" name="orderId" value={order.id} />
              <select
                name="status"
                defaultValue={order.status}
                className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm"
              >
                {ORDER_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {orderStatusLabel(status)}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="w-full rounded-full bg-ink px-5 py-2.5 text-sm font-bold text-paper"
              >
                Save status
              </button>
            </form>
          </section>

          <section className="rounded-2xl border border-ink/10 p-5 text-sm">
            <h3 className="font-bold">Shipping to</h3>
            <address className="mt-2 space-y-0.5 text-muted not-italic">
              <p>{order.shippingName}</p>
              <p>{order.shippingLine1}</p>
              {order.shippingLine2 ? <p>{order.shippingLine2}</p> : null}
              <p>
                {order.shippingCity} {order.shippingPostalCode}
              </p>
              <p>{order.shippingCountry}</p>
            </address>

            <p className="mt-4 text-xs text-muted">
              {order.userId ? "Placed by a signed-in account." : "Guest checkout."}
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
