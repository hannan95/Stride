import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { db } from "@/shared/db";
import { orderItems, orders } from "./schema";
import type { Order, OrderItem, OrderStatus } from "./schema";

/**
 * Module / orders — queries
 * -------------------------
 * Read side of the order module. Orders are written at checkout (not built yet)
 * and updated by the admin panel, which reads them here.
 *
 * An order is a snapshot: name, size and unit price are copied in at purchase
 * time, so these queries never join the catalog to render a receipt.
 */

export const ORDER_STATUSES: OrderStatus[] = [
  "pending_payment",
  "paid",
  "fulfilled",
  "cancelled",
];

const STATUS_LABELS: Record<OrderStatus, string> = {
  pending_payment: "Awaiting payment",
  paid: "Paid",
  fulfilled: "Fulfilled",
  cancelled: "Cancelled",
};

export function orderStatusLabel(status: OrderStatus): string {
  return STATUS_LABELS[status];
}

export interface OrderSummary extends Order {
  itemCount: number;
}

/** Units per order, aggregated in SQL so the list stays one query. */
const itemCounts = db
  .select({
    orderId: orderItems.orderId,
    itemCount: sql<number>`coalesce(sum(${orderItems.quantity}), 0)::int`.as("item_count"),
  })
  .from(orderItems)
  .groupBy(orderItems.orderId)
  .as("item_counts");

export async function listOrders(): Promise<OrderSummary[]> {
  const rows = await db
    .select({ order: orders, itemCount: itemCounts.itemCount })
    .from(orders)
    .leftJoin(itemCounts, eq(itemCounts.orderId, orders.id))
    .orderBy(desc(orders.createdAt));

  return rows.map((row) => ({ ...row.order, itemCount: row.itemCount ?? 0 }));
}

export interface OrderDetail extends Order {
  items: OrderItem[];
}

export async function getOrderById(id: string): Promise<OrderDetail | null> {
  const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  if (!order) return null;

  const items = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.orderId, order.id))
    .orderBy(asc(orderItems.id));

  return { ...order, items };
}

/**
 * The shopper-facing lookup.
 *
 * Checkout hands the browser a reference (STR-8F2K9A) and nothing else. The
 * reference is the access token for that page: it is random, unguessable and
 * only ever shown to the person who placed the order, which is what lets guests
 * — who have no account to sign in with — read their own receipt.
 */
export async function getOrderByReference(reference: string): Promise<OrderDetail | null> {
  const [order] = await db.select().from(orders).where(eq(orders.reference, reference)).limit(1);
  if (!order) return null;

  const items = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.orderId, order.id))
    .orderBy(asc(orderItems.id));

  return { ...order, items };
}

/** One account's own orders, newest first — the account page list. */
export async function listOrdersForUser(userId: string): Promise<OrderSummary[]> {
  const rows = await db
    .select({ order: orders, itemCount: itemCounts.itemCount })
    .from(orders)
    .leftJoin(itemCounts, eq(itemCounts.orderId, orders.id))
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.createdAt));

  return rows.map((row) => ({ ...row.order, itemCount: row.itemCount ?? 0 }));
}

/**
 * Analytics
 * ---------
 * One read model over the same two tables the orders list uses. Everything is
 * aggregated in SQL: the store is small, but pulling every order into Node to
 * sum it is the kind of thing that stops being fine at exactly the wrong time.
 *
 * Revenue means money that was actually collected — `paid` and `fulfilled`.
 * A `pending_payment` order is reported separately as money still at risk, and
 * `cancelled` orders never count.
 *
 * Days are UTC days. The store has no notion of the owner's time zone, and a
 * fixed boundary is better than a boundary that moves with the viewer.
 */

const PAID_STATUSES: OrderStatus[] = ["paid", "fulfilled"];

export interface SalesDay {
  /** UTC day, YYYY-MM-DD. */
  day: string;
  revenueCents: number;
  orderCount: number;
}

export interface TopProduct {
  productSlug: string;
  productName: string;
  units: number;
  revenueCents: number;
}

export interface StoreAnalytics {
  /** Length of the window, in days, ending today. */
  days: number;
  /** First day covered, YYYY-MM-DD (UTC). */
  startDay: string;
  revenueCents: number;
  ordersPlaced: number;
  paidOrders: number;
  averageOrderCents: number;
  unitsSold: number;
  awaitingOrders: number;
  awaitingCents: number;
  cancelledOrders: number;
  series: SalesDay[];
  statusCounts: { status: OrderStatus; count: number }[];
  topProducts: TopProduct[];
  allTimeRevenueCents: number;
  allTimePaidOrders: number;
}

/** The UTC timestamp of local midnight `days - 1` days ago. */
function windowStart(days: number): Date {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return start;
}

function utcDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export async function getStoreAnalytics(days = 30): Promise<StoreAnalytics> {
  const start = windowStart(days);
  const paidInWindow = and(inArray(orders.status, PAID_STATUSES), gte(orders.createdAt, start));

  // Postgres truncates in the session time zone unless told otherwise; `at time
  // zone 'utc'` makes the day boundary explicit and independent of the server.
  const dayBucket = sql`date_trunc('day', ${orders.createdAt} at time zone 'utc')`;

  const [dailyRows, windowRows, unitRows, statusRows, topProducts, allTimeRows] = await Promise.all([
    db
      .select({
        day: sql<string>`to_char(${dayBucket}, 'YYYY-MM-DD')`,
        revenueCents: sql<number>`coalesce(sum(${orders.totalCents}), 0)::int`,
        orderCount: sql<number>`count(*)::int`,
      })
      .from(orders)
      .where(paidInWindow)
      .groupBy(dayBucket)
      .orderBy(dayBucket),

    db
      .select({
        ordersPlaced: sql<number>`count(*)::int`,
        paidOrders: sql<number>`count(*) filter (where ${orders.status} in ('paid', 'fulfilled'))::int`,
        revenueCents: sql<number>`coalesce(sum(${orders.totalCents}) filter (where ${orders.status} in ('paid', 'fulfilled')), 0)::int`,
        awaitingOrders: sql<number>`count(*) filter (where ${orders.status} = 'pending_payment')::int`,
        awaitingCents: sql<number>`coalesce(sum(${orders.totalCents}) filter (where ${orders.status} = 'pending_payment'), 0)::int`,
        cancelledOrders: sql<number>`count(*) filter (where ${orders.status} = 'cancelled')::int`,
      })
      .from(orders)
      .where(gte(orders.createdAt, start)),

    db
      .select({ units: sql<number>`coalesce(sum(${orderItems.quantity}), 0)::int` })
      .from(orderItems)
      .innerJoin(orders, eq(orderItems.orderId, orders.id))
      .where(paidInWindow),

    db
      .select({ status: orders.status, count: sql<number>`count(*)::int` })
      .from(orders)
      .groupBy(orders.status),

    db
      .select({
        productSlug: orderItems.productSlug,
        productName: orderItems.productName,
        units: sql<number>`sum(${orderItems.quantity})::int`,
        revenueCents: sql<number>`sum(${orderItems.lineTotalCents})::int`,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orderItems.orderId, orders.id))
      .where(paidInWindow)
      .groupBy(orderItems.productSlug, orderItems.productName)
      .orderBy(desc(sql`sum(${orderItems.lineTotalCents})`))
      .limit(5),

    db
      .select({
        revenueCents: sql<number>`coalesce(sum(${orders.totalCents}), 0)::int`,
        paidOrders: sql<number>`count(*)::int`,
      })
      .from(orders)
      .where(inArray(orders.status, PAID_STATUSES)),
  ]);

  // Days with no sales get a row too, so the chart has one bar per day instead
  // of a compressed strip of only the days that happened to sell something.
  const byDay = new Map(dailyRows.map((row) => [row.day, row]));
  const series: SalesDay[] = [];
  for (let offset = 0; offset < days; offset += 1) {
    const key = utcDayKey(new Date(start.getTime() + offset * 86_400_000));
    const row = byDay.get(key);
    series.push({ day: key, revenueCents: row?.revenueCents ?? 0, orderCount: row?.orderCount ?? 0 });
  }

  const totals = windowRows[0];
  const revenueCents = totals?.revenueCents ?? 0;
  const paidOrders = totals?.paidOrders ?? 0;

  return {
    days,
    startDay: utcDayKey(start),
    revenueCents,
    ordersPlaced: totals?.ordersPlaced ?? 0,
    paidOrders,
    averageOrderCents: paidOrders > 0 ? Math.round(revenueCents / paidOrders) : 0,
    unitsSold: unitRows[0]?.units ?? 0,
    awaitingOrders: totals?.awaitingOrders ?? 0,
    awaitingCents: totals?.awaitingCents ?? 0,
    cancelledOrders: totals?.cancelledOrders ?? 0,
    series,
    statusCounts: statusRows,
    topProducts,
    allTimeRevenueCents: allTimeRows[0]?.revenueCents ?? 0,
    allTimePaidOrders: allTimeRows[0]?.paidOrders ?? 0,
  };
}

/** Order count per account id — how the admin account list knows who buys. */
export async function countOrdersByUser(): Promise<Map<string, number>> {
  const rows = await db
    .select({ userId: orders.userId, count: sql<number>`count(*)::int` })
    .from(orders)
    .groupBy(orders.userId);

  const byUser = new Map<string, number>();
  for (const row of rows) {
    if (row.userId) byUser.set(row.userId, row.count);
  }
  return byUser;
}
