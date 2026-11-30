import { asc, desc, eq, sql } from "drizzle-orm";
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
