import { and, asc, eq, lt, sql } from "drizzle-orm";
import { db } from "@/shared/db";
import { logger } from "@/shared/logging";
import { emailOutbox, type EmailOutboxRow } from "./schema";
import { emailDeliveryConfigured, sendEmail } from "./transport";

/**
 * Module / email — outbox
 * -----------------------
 * Write intent now, deliver later.
 *
 * `enqueueEmail` is the only thing a request path calls. It is safe to call in
 * the middle of a webhook: it never throws, and the unique `dedupeKey` means a
 * replayed Stripe event inserts nothing.
 *
 * `drainOutbox` is the sender. It is deliberately boring and safe to run from
 * two places at once (an `after()` callback and the cron sweep): each row is
 * *claimed* with a conditional `UPDATE … WHERE status = 'pending'`, so only one
 * caller can move it to `sending`, and the loser simply skips it.
 *
 * A row that dies mid-send (the instance was killed) would sit in `sending`
 * forever, so anything stuck there for more than ten minutes is put back in the
 * queue at the start of a drain.
 */

/** Give up after this many tries; a permanently bad address shouldn't retry daily forever. */
const MAX_ATTEMPTS = 5;

/** How long a claimed row may sit in `sending` before another drain may take it. */
const STALE_SENDING_MS = 10 * 60 * 1000;

const scope = logger.child("email:outbox");

export interface EnqueueInput {
  /** Unique intent, e.g. `order-confirmation:<order id>`. */
  dedupeKey: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}

/**
 * Queue one email. Returns true when a new row was written, false when the
 * intent already existed (or the database refused, which is logged).
 *
 * Callers sit on request paths that must not fail: checkout, the Stripe
 * webhook, sign-up. So a missing table (migration not applied yet) degrades to
 * a log line instead of a 500.
 */
export async function enqueueEmail(input: EnqueueInput): Promise<boolean> {
  try {
    const inserted = await db
      .insert(emailOutbox)
      .values({
        dedupeKey: input.dedupeKey,
        toEmail: input.to,
        subject: input.subject,
        html: input.html,
        textBody: input.text,
      })
      .onConflictDoNothing({ target: emailOutbox.dedupeKey })
      .returning({ id: emailOutbox.id });

    if (inserted.length === 0) {
      scope.debug("duplicate_suppressed", { dedupeKey: input.dedupeKey });
      return false;
    }

    return true;
  } catch (error) {
    scope.error("enqueue_failed", {
      dedupeKey: input.dedupeKey,
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}

export interface DrainResult {
  sent: number;
  failed: number;
  /** Rows that could not be sent now and stay queued. */
  retrying: number;
}

export async function drainOutbox({ limit = 10 }: { limit?: number } = {}): Promise<DrainResult> {
  const result: DrainResult = { sent: 0, failed: 0, retrying: 0 };

  if (!emailDeliveryConfigured) {
    scope.debug("drain_skipped", { reason: "RESEND_API_KEY is not set" });
    return result;
  }

  // Re-queue anything a previous drain claimed and then lost.
  await db
    .update(emailOutbox)
    .set({ status: "pending", updatedAt: new Date() })
    .where(
      and(
        eq(emailOutbox.status, "sending"),
        lt(emailOutbox.updatedAt, new Date(Date.now() - STALE_SENDING_MS)),
      ),
    );

  const candidates = await db
    .select({ id: emailOutbox.id })
    .from(emailOutbox)
    .where(eq(emailOutbox.status, "pending"))
    .orderBy(asc(emailOutbox.createdAt))
    .limit(limit);

  if (candidates.length === 0) return result;

  for (const candidate of candidates) {
    const claimed = await db
      .update(emailOutbox)
      .set({
        status: "sending",
        attempts: sql`${emailOutbox.attempts} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(emailOutbox.id, candidate.id), eq(emailOutbox.status, "pending")))
      .returning();

    const row = claimed[0];
    if (!row) continue; // Another drain got there first.

    const outcome = await sendEmail({
      to: row.toEmail,
      subject: row.subject,
      html: row.html,
      text: row.textBody,
    });

    if (outcome.ok) {
      await settleSent(row, outcome.providerId);
      result.sent += 1;
      continue;
    }

    const exhausted = row.attempts >= MAX_ATTEMPTS;
    await settleFailed(row, outcome.error, exhausted);

    if (exhausted) {
      result.failed += 1;
      scope.error("gave_up", { id: row.id, dedupeKey: row.dedupeKey, error: outcome.error });
    } else {
      result.retrying += 1;
      scope.warn("send_failed_retrying", {
        id: row.id,
        dedupeKey: row.dedupeKey,
        attempts: row.attempts,
        error: outcome.error,
      });
    }
  }

  return result;
}

async function settleSent(row: EmailOutboxRow, providerId: string | null): Promise<void> {
  await db
    .update(emailOutbox)
    .set({
      status: "sent",
      providerId,
      lastError: null,
      sentAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(emailOutbox.id, row.id));

  scope.info("sent", { id: row.id, to: row.toEmail, subject: row.subject });
}

async function settleFailed(
  row: EmailOutboxRow,
  error: string,
  exhausted: boolean,
): Promise<void> {
  await db
    .update(emailOutbox)
    .set({
      status: exhausted ? "failed" : "pending",
      lastError: error.slice(0, 500),
      updatedAt: new Date(),
    })
    .where(eq(emailOutbox.id, row.id));
}
