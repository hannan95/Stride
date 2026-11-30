import Link from "next/link";
import { Suspense } from "react";
import { listOrders } from "@/modules/orders";
import { formatPrice } from "@/shared/site";
import { formatDate } from "../format";
import { ErrorNote } from "../product-fields";
import { StatusBadge } from "./status-badge";

export const metadata = { title: "Orders" };

interface PageProps {
  searchParams: Promise<{ error?: string }>;
}

export default function AdminOrdersPage({ searchParams }: PageProps) {
  return (
    <div>
      <h2 className="text-xl font-black tracking-tight">Orders</h2>
      <p className="mt-1 text-sm text-muted">
        Newest first. Open an order to change its status.
      </p>

      <Suspense fallback={<p className="mt-6 text-sm text-muted">Loading orders…</p>}>
        <OrderTable searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function OrderTable({ searchParams }: PageProps) {
  const params = await searchParams;
  const orders = await listOrders();

  return (
    <div className="mt-6 space-y-4">
      <ErrorNote message={params.error} />

      {orders.length === 0 ? (
        <p className="rounded-2xl border border-ink/10 px-5 py-12 text-center text-sm text-muted">
          No orders yet. Every checkout lands here immediately — pending, paid or
          cancelled.
        </p>
      ) : (
        <ul className="divide-y divide-ink/10 border-y border-ink/10">
          {orders.map((order) => (
            <li key={order.id} className="flex flex-wrap items-center gap-4 py-4">
              <div className="min-w-36 flex-1">
                <Link
                  href={`/admin/orders/${order.id}`}
                  className="font-mono text-sm font-semibold underline-offset-4 hover:underline"
                >
                  {order.reference}
                </Link>
                <p className="text-xs text-muted">{formatDate(order.createdAt)}</p>
              </div>

              <div className="min-w-40 truncate text-sm text-muted">{order.email}</div>

              <div className="w-20 text-xs text-muted">
                {order.itemCount} {order.itemCount === 1 ? "item" : "items"}
              </div>

              <div className="tabular w-24 text-sm font-semibold">
                {formatPrice(order.totalCents)}
              </div>

              <StatusBadge status={order.status} />

              <Link
                href={`/admin/orders/${order.id}`}
                className="rounded-full border border-ink/15 px-4 py-2 text-xs font-semibold"
              >
                Open
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
