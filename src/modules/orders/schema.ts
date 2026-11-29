import { relations } from "drizzle-orm";
import {
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Module / orders — schema
 * ------------------------
 * An order is a *snapshot*. It copies the product name, size and unit price at
 * the moment of purchase, because the catalog keeps changing and an old receipt
 * must keep showing what the customer actually bought at the price they paid.
 *
 * Lifecycle: pending_payment -> paid -> fulfilled, with pending_payment ->
 * cancelled when payment never arrives (stock is returned at that point).
 *
 * `userId` and `variantId` are opaque ids: no cross-module foreign key, so the
 * orders module can be reasoned about without reading catalog's or auth's
 * tables. FKs are enforced inside a module, ids across modules.
 */

export const orderStatusEnum = pgEnum("order_status", [
  "pending_payment",
  "paid",
  "cancelled",
  "fulfilled",
]);

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Human-facing reference shown on the confirmation page, e.g. STR-8F2K9A. */
    reference: text("reference").notNull(),
    /** Null for guest checkout; opaque id from auth otherwise. */
    userId: text("user_id"),
    email: text("email").notNull(),
    status: orderStatusEnum("status").notNull().default("pending_payment"),

    // Money is stored in cents, computed server-side from the catalog.
    subtotalCents: integer("subtotal_cents").notNull(),
    shippingCents: integer("shipping_cents").notNull().default(0),
    totalCents: integer("total_cents").notNull(),
    currency: text("currency").notNull().default("usd"),

    // Shipping address, captured as flat columns for the MVP.
    shippingName: text("shipping_name").notNull(),
    shippingLine1: text("shipping_line1").notNull(),
    shippingLine2: text("shipping_line2"),
    shippingCity: text("shipping_city").notNull(),
    shippingPostalCode: text("shipping_postal_code").notNull(),
    shippingCountry: text("shipping_country").notNull(),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("orders_reference_key").on(table.reference),
    index("orders_user_id_idx").on(table.userId),
    index("orders_status_idx").on(table.status),
    index("orders_created_at_idx").on(table.createdAt),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    /** Opaque catalog variant id, kept for stock restoration. */
    variantId: uuid("variant_id").notNull(),
    productSlug: text("product_slug").notNull(),
    productName: text("product_name").notNull(),
    imageKey: text("image_key").notNull().default(""),
    size: text("size").notNull(),
    unitPriceCents: integer("unit_price_cents").notNull(),
    quantity: integer("quantity").notNull(),
    lineTotalCents: integer("line_total_cents").notNull(),
  },
  (table) => [index("order_items_order_id_idx").on(table.orderId)],
);

export const ordersRelations = relations(orders, ({ many }) => ({
  items: many(orderItems),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }),
}));

export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
export type OrderStatus = Order["status"];
