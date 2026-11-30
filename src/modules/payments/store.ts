import { and, eq } from "drizzle-orm";
import { db } from "@/shared/db";
import { payments } from "./schema";

/**
 * Module / payments — writes
 * --------------------------
 * A payment row is the record of *one attempt* to take money for an order.
 *
 * Every transition is written as a conditional update (`WHERE status = ...`),
 * which is what makes the webhook safe to receive twice: Stripe retries
 * deliveries, and a replayed event finds the row already moved on and changes
 * nothing. The caller can tell the difference from the returned boolean.
 */

export interface RecordAttemptInput {
  orderId: string;
  sessionId: string;
  amountCents: number;
  currency: string;
}

/** Created the moment the Checkout session is, so the session id always exists. */
export async function recordPaymentAttempt(input: RecordAttemptInput): Promise<void> {
  await db
    .insert(payments)
    .values({
      orderId: input.orderId,
      providerSessionId: input.sessionId,
      amountCents: input.amountCents,
      currency: input.currency,
      status: "pending",
    })
    // A retry for the same order gets a fresh session id, so this only guards
    // against the same session being recorded twice.
    .onConflictDoNothing({ target: payments.providerSessionId });
}

/** pending -> succeeded. Returns false when it was already settled. */
export async function markPaymentSucceeded({
  sessionId,
  paymentIntentId,
}: {
  sessionId: string;
  paymentIntentId: string | null;
}): Promise<boolean> {
  const updated = await db
    .update(payments)
    .set({
      status: "succeeded",
      providerPaymentIntentId: paymentIntentId,
      failureReason: null,
      updatedAt: new Date(),
    })
    .where(and(eq(payments.providerSessionId, sessionId), eq(payments.status, "pending")))
    .returning({ id: payments.id });

  return updated.length > 0;
}

/** pending -> failed. Returns false when it was already settled. */
export async function markPaymentFailed({
  sessionId,
  reason,
}: {
  sessionId: string;
  reason: string;
}): Promise<boolean> {
  const updated = await db
    .update(payments)
    .set({ status: "failed", failureReason: reason, updatedAt: new Date() })
    .where(and(eq(payments.providerSessionId, sessionId), eq(payments.status, "pending")))
    .returning({ id: payments.id });

  return updated.length > 0;
}

/**
 * The order a session belongs to.
 *
 * Normally read from the session metadata the webhook receives. This is the
 * fallback for events whose metadata is missing — the payment row was written
 * by us at session creation, so it always knows the order.
 */
export async function getOrderIdForSession(sessionId: string): Promise<string | null> {
  const [row] = await db
    .select({ orderId: payments.orderId })
    .from(payments)
    .where(eq(payments.providerSessionId, sessionId))
    .limit(1);

  return row?.orderId ?? null;
}
