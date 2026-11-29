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
 * Module / payments — schema
 * --------------------------
 * One row per attempt to take money for an order. The `orderId` is an opaque id
 * with **no foreign key to orders**: payments must not import the orders module
 * (the dependency only runs orders -> payments). The webhook route handler is
 * the adapter that connects the two.
 *
 * `providerSessionId` is the Stripe Checkout Session id, and it is unique:
 * a replayed webhook can never credit the same session twice.
 */

export const paymentStatusEnum = pgEnum("payment_status", [
  "pending",
  "succeeded",
  "failed",
  "refunded",
]);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Opaque order id — deliberately not a foreign key. */
    orderId: uuid("order_id").notNull(),
    provider: text("provider").notNull().default("stripe"),
    providerSessionId: text("provider_session_id").notNull(),
    providerPaymentIntentId: text("provider_payment_intent_id"),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull().default("usd"),
    status: paymentStatusEnum("status").notNull().default("pending"),
    failureReason: text("failure_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("payments_provider_session_id_key").on(table.providerSessionId),
    index("payments_order_id_idx").on(table.orderId),
  ],
);

export type Payment = typeof payments.$inferSelect;
export type PaymentStatus = Payment["status"];
