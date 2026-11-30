import Link from "next/link";
import { Suspense } from "react";
import { listAccounts } from "@/modules/auth";
import { listProducts } from "@/modules/catalog";
import { listOrders, orderStatusLabel } from "@/modules/orders";
import { formatPrice } from "@/shared/site";

export const metadata = { title: "Admin overview" };

export default function AdminOverviewPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading the numbers…</p>}>
      <Overview />
    </Suspense>
  );
}

async function Overview() {
  const [products, orders, accounts] = await Promise.all([
    listProducts(),
    listOrders(),
    listAccounts(),
  ]);

  const soldOut = products.filter((product) => !product.inStock).length;
  const openOrders = orders.filter(
    (order) => order.status === "pending_payment" || order.status === "paid",
  ).length;

  const newestAccounts = accounts.slice(0, 5);
  const newestOrders = orders.slice(0, 5);

  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Products" value={String(products.length)} note={`${soldOut} sold out`} />
        <Stat label="Orders" value={String(orders.length)} note={`${openOrders} need attention`} />
        <Stat label="Accounts" value={String(accounts.length)} note="registered shoppers" />
        <Stat
          label="Revenue"
          value={formatPrice(
            orders.filter((order) => order.status !== "cancelled").reduce((sum, o) => sum + o.totalCents, 0),
          )}
          note="excluding cancelled"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-ink/10 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Newest accounts</h2>
            <Link href="/admin/users" className="text-xs font-semibold underline underline-offset-4">
              See all
            </Link>
          </div>

          {newestAccounts.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No accounts yet.</p>
          ) : (
            <ul className="mt-4 space-y-3 text-sm">
              {newestAccounts.map((account) => (
                <li key={account.id} className="flex items-center justify-between gap-3">
                  <span className="truncate font-medium">{account.email}</span>
                  <span className="shrink-0 text-xs text-muted">{formatDate(account.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-ink/10 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Latest orders</h2>
            <Link href="/admin/orders" className="text-xs font-semibold underline underline-offset-4">
              See all
            </Link>
          </div>

          {newestOrders.length === 0 ? (
            <p className="mt-4 text-sm text-muted">
              No orders yet. They appear here as soon as checkout is live.
            </p>
          ) : (
            <ul className="mt-4 space-y-3 text-sm">
              {newestOrders.map((order) => (
                <li key={order.id} className="flex items-center justify-between gap-3">
                  <Link
                    href={`/admin/orders/${order.id}`}
                    className="truncate font-medium underline underline-offset-4"
                  >
                    {order.reference}
                  </Link>
                  <span className="shrink-0 text-xs text-muted">
                    {formatPrice(order.totalCents)} · {orderStatusLabel(order.status)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/admin/products/new"
          className="rounded-full bg-ink px-5 py-3 text-sm font-bold text-paper"
        >
          Add a product
        </Link>
        <Link
          href="/admin/products"
          className="rounded-full border border-ink/15 px-5 py-3 text-sm font-semibold"
        >
          Update prices and stock
        </Link>
      </div>
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-2xl bg-paper-dim p-5">
      <p className="text-xs font-semibold tracking-[0.14em] text-muted uppercase">{label}</p>
      <p className="tabular mt-2 text-3xl font-black tracking-tight">{value}</p>
      <p className="mt-1 text-xs text-muted">{note}</p>
    </div>
  );
}

function formatDate(value: Date): string {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(value);
}
