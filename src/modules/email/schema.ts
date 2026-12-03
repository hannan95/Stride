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
 * Module / email — schema
 * -----------------------
 * An **outbox**, not a send call. The reason is the webhook: Stripe gives an
 * endpoint a few seconds and retries for days, so a mail API having a bad
 * morning must never be the reason an order fails to become `paid`.
 *
 * So the webhook writes a row ("this order needs a receipt"), answers Stripe
 * 200, and the message is sent after the response with `after()` — or, if that
 * instance died first, by the cron sweep. The row is the durable record of that
 * intent; nothing is lost if the send fails.
 *
 * `dedupeKey` is unique and is the whole idempotency story: Stripe can deliver
 * the same event twice, and the second enqueue finds the key already there and
 * inserts nothing. Retries resend the *same* row, so a customer can never get
 * two receipts for one order.
 *
 * `status` is the retry state machine:
 *   pending -> sending -> sent
 *                      -> pending (attempts < 5, tries again)
 *                      -> failed  (gave up; visible in the table)
 */

export const emailStatusEnum = pgEnum("email_status", ["pending", "sending", "sent", "failed"]);

export const emailOutbox = pgTable(
  "email_outbox",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Unique intent key, e.g. `order-confirmation:<order id>`. */
    dedupeKey: text("dedupe_key").notNull(),
    toEmail: text("to_email").notNull(),
    subject: text("subject").notNull(),
    html: text("html").notNull(),
    textBody: text("text_body").notNull(),
    status: emailStatusEnum("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    /** Resend's message id once it accepted the mail. */
    providerId: text("provider_id"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("email_outbox_dedupe_key_key").on(table.dedupeKey),
    index("email_outbox_status_idx").on(table.status),
    index("email_outbox_created_at_idx").on(table.createdAt),
  ],
);

export type EmailOutboxRow = typeof emailOutbox.$inferSelect;
export type EmailStatus = EmailOutboxRow["status"];
