import { relations } from "drizzle-orm";
import { index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { productVariants } from "@/modules/catalog/schema";

/**
 * Module / cart — schema
 * ----------------------
 * A cart belongs to a guest (httpOnly `cart_id` cookie) and is later claimed by
 * a user on login, so `userId` is nullable.
 *
 * `cart_items` stores a variant id and a quantity — never a price. The price is
 * resolved from the catalog when the cart is read and again when the order is
 * created. A cart that remembers yesterday's price is a bug waiting to happen.
 *
 * The variant reference is the one place cart reaches into catalog's tables.
 * That direction (cart -> catalog) is allowed; catalog never imports cart.
 */

export const carts = pgTable(
  "carts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Opaque id from the auth module — no cross-module foreign key. */
    userId: text("user_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("carts_user_id_idx").on(table.userId)],
);

export const cartItems = pgTable(
  "cart_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cartId: uuid("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    variantId: uuid("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "cascade" }),
    quantity: integer("quantity").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // One row per variant: adding the same size again increments quantity.
    uniqueIndex("cart_items_cart_id_variant_id_key").on(table.cartId, table.variantId),
    index("cart_items_cart_id_idx").on(table.cartId),
  ],
);

export const cartsRelations = relations(carts, ({ many }) => ({
  items: many(cartItems),
}));

export const cartItemsRelations = relations(cartItems, ({ one }) => ({
  cart: one(carts, { fields: [cartItems.cartId], references: [carts.id] }),
}));

export type Cart = typeof carts.$inferSelect;
export type CartItem = typeof cartItems.$inferSelect;
