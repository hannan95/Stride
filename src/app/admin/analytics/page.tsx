import { connection } from "next/server";
import { Suspense } from "react";
import { getStoreAnalytics, ORDER_STATUSES, orderStatusLabel } from "@/modules/orders";
import type { OrderStatus, StoreAnalytics } from "@/modules/orders";
import { formatPrice } from "@/shared/site";

/**
 * Admin — analytics.
 *
 * A read model, not a tracking script. Every number here comes from the orders
 * and order_items tables, which means it counts what actually happened (paid,
 * awaiting payment, cancelled) rather than what a browser claimed. Visits and
 * traffic sources are deliberately out of scope: nothing on the storefront
 * reports them, and inventing a number for them would be worse than the gap.
 */

export const metadata = { title: "Analytics" };

/** Rolling window, in days, ending today (UTC). */
const WINDOW_DAYS = 30;

export default function AdminAnalyticsPage() {
  return (
    <div>
      <h2 className="text-xl font-black tracking-tight">Analytics</h2>
      <p className="mt-1 max-w-2xl text-sm text-muted">
        Order activity for the last {WINDOW_DAYS} days, read straight from Postgres. Only paid and
        fulfilled orders count as revenue. Visits are not measured — no analytics script runs on the
        storefront.
      </p>

      <Suspense fallback={<p className="mt-6 text-sm text-muted">Loading the numbers…</p>}>
        <AnalyticsReport />
      </Suspense>
    </div>
  );
}

async function AnalyticsReport() {
  // "Last 30 days" depends on the moment the page is opened, so this page is a
  // per-request render rather than something the build can freeze: without this,
  // the build fails on the current time inside the window calculation.
  await connection();

  const analytics = await getStoreAnalytics(WINDOW_DAYS);

  const paymentRate =
    analytics.ordersPlaced === 0 ? 0 : analytics.paidOrders / analytics.ordersPlaced;

  return (
    <div className="mt-6 space-y-8">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Revenue"
          value={formatPrice(analytics.revenueCents)}
          note={`${analytics.paidOrders} paid ${analytics.paidOrders === 1 ? "order" : "orders"}`}
        />
        <Stat
          label="Average order"
          value={formatPrice(analytics.averageOrderCents)}
          note={`${analytics.unitsSold} ${analytics.unitsSold === 1 ? "shoe" : "shoes"} sold`}
        />
        <Stat
          label="Payment rate"
          value={`${Math.round(paymentRate * 100)}%`}
          note={`${analytics.paidOrders} of ${analytics.ordersPlaced} placed`}
        />
        <Stat
          label="Awaiting payment"
          value={String(analytics.awaitingOrders)}
          note={`${formatPrice(analytics.awaitingCents)} not collected`}
        />
      </div>

      <section className="rounded-2xl border border-ink/10 p-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold">Revenue by day</h3>
            <p className="mt-1 text-xs text-muted">
              {shortDay(analytics.startDay)} – {shortDay(analytics.series[analytics.series.length - 1]?.day ?? analytics.startDay)}
            </p>
          </div>
          <p className="tabular text-xs text-muted">
            {formatPrice(Math.max(...analytics.series.map((point) => point.revenueCents), 0))} peak
          </p>
        </div>

        <RevenueChart analytics={analytics} />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-ink/10 p-5">
          <h3 className="text-sm font-bold">Best sellers</h3>
          <p className="mt-1 text-xs text-muted">By revenue, paid orders only.</p>

          {analytics.topProducts.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No paid sales in this window yet.</p>
          ) : (
            <ol className="mt-4 space-y-3 text-sm">
              {analytics.topProducts.map((product, index) => (
                <li key={product.productSlug} className="flex items-baseline justify-between gap-3">
                  <span className="truncate">
                    <span className="tabular mr-2 text-xs text-muted">{index + 1}</span>
                    <span className="font-medium">{product.productName}</span>
                  </span>
                  <span className="tabular shrink-0 text-xs text-muted">
                    {product.units} × · {formatPrice(product.revenueCents)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="rounded-2xl border border-ink/10 p-5">
          <h3 className="text-sm font-bold">All orders, by status</h3>
          <p className="mt-1 text-xs text-muted">Every order ever placed, all time.</p>

          {analytics.statusCounts.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No orders yet.</p>
          ) : (
            <dl className="mt-4 space-y-2 text-sm">
              {sortStatuses(analytics.statusCounts).map((row) => (
                <div key={row.status} className="flex items-center justify-between gap-3">
                  <dt className="text-muted">{orderStatusLabel(row.status)}</dt>
                  <dd className="tabular font-semibold">{row.count}</dd>
                </div>
              ))}
              <div className="flex items-center justify-between gap-3 border-t border-ink/10 pt-2">
                <dt className="text-muted">Lifetime revenue</dt>
                <dd className="tabular font-semibold">{formatPrice(analytics.allTimeRevenueCents)}</dd>
              </div>
            </dl>
          )}
        </section>
      </div>
    </div>
  );
}

/**
 * A bar per day, drawn with divs. There is no chart library in this project and
 * a 30-point bar chart does not justify adding one: heights are a percentage of
 * the busiest day, and each bar carries its own numbers in `title`.
 */
function RevenueChart({ analytics }: { analytics: StoreAnalytics }) {
  const peak = Math.max(...analytics.series.map((point) => point.revenueCents), 0);
  const first = analytics.series[0]?.day ?? analytics.startDay;
  const last = analytics.series[analytics.series.length - 1]?.day ?? analytics.startDay;

  return (
    <div className="mt-5">
      <div
        className="flex h-40 items-end gap-[3px]"
        role="img"
        aria-label={`Daily revenue, ${shortDay(first)} to ${shortDay(last)}`}
      >
        {analytics.series.map((point) => (
          <div
            key={point.day}
            title={`${shortDay(point.day)} · ${formatPrice(point.revenueCents)} · ${point.orderCount} ${
              point.orderCount === 1 ? "order" : "orders"
            }`}
            className={
              point.revenueCents > 0
                ? "flex-1 rounded-t bg-ink transition-colors hover:bg-ink/70"
                : "flex-1 rounded-t bg-ink/15"
            }
            style={{
              height:
                point.revenueCents > 0 && peak > 0
                  ? `${Math.max((point.revenueCents / peak) * 100, 3)}%`
                  : "2px",
            }}
          />
        ))}
      </div>

      <div className="mt-2 flex justify-between text-[11px] text-muted">
        <span>{shortDay(first)}</span>
        <span>{peak === 0 ? "No paid orders in this window" : formatPrice(peak)}</span>
        <span>{shortDay(last)}</span>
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

/** "2026-12-03" -> "Dec 3", formatted in UTC so the label matches the bucket. */
function shortDay(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, date)));
}

/** Statuses in lifecycle order, so the table reads rather than sorts randomly. */
function sortStatuses(rows: { status: OrderStatus; count: number }[]) {
  const position = new Map(ORDER_STATUSES.map((status, index) => [status, index]));
  return [...rows].sort(
    (a, b) => (position.get(a.status) ?? 99) - (position.get(b.status) ?? 99),
  );
}
