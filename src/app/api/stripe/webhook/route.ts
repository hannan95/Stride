import { revalidatePath } from "next/cache";
import { after } from "next/server";
import type Stripe from "stripe";
import { adminContactEmail } from "@/modules/auth";
import {
  drainOutbox,
  queueOrderCancelled,
  queueOrderConfirmed,
  queueOwnerNewOrder,
} from "@/modules/email";
import { cancelOrderAndRestock, getOrderById, markOrderPaid } from "@/modules/orders";
import {
  getOrderIdForSession,
  markPaymentFailed,
  markPaymentSucceeded,
  parseWebhookEvent,
  stripeWebhookConfigured,
} from "@/modules/payments";
import { describeError, LogEvents, logger } from "@/shared/logging";

/**
 * POST /api/stripe/webhook
 * ------------------------
 * The only place an order becomes paid.
 *
 * The confirmation page never trusts `?payment=return` — anyone can type that
 * URL. Money is confirmed here, by a request Stripe signed with the endpoint's
 * signing secret, and nowhere else.
 *
 * Three rules this handler keeps:
 *
 *  - **Verify first.** The signature is checked before the body is read for
 *    meaning, so a forged request can never mark an order paid.
 *  - **Be idempotent.** Stripe retries for days. Every state change is a
 *    conditional update (`WHERE status = 'pending_payment'`), so a duplicate
 *    delivery does nothing and still gets a 200 — which is what stops Stripe
 *    retrying forever.
 *  - **Fail loudly, not silently.** A database error returns 500 so Stripe
 *    retries; only a bad signature returns 400, because retrying that is
 *    pointless.
 *
 * This file is wiring between two modules: payments never imports orders, so
 * the route is where a session id becomes an order status.
 *
 * The Node.js runtime is the default for route handlers here. It is required:
 * signature verification and the Postgres driver both need Node's crypto and
 * raw TCP, which the edge runtime does not provide. (A `runtime` segment export
 * is not allowed while `cacheComponents` is on, so this is left implicit.)
 */

export async function POST(request: Request): Promise<Response> {
  if (!stripeWebhookConfigured) {
    logger.warn(LogEvents.paymentFailed, {
      reason: "STRIPE_WEBHOOK_SECRET is not set, so no delivery can be verified",
    });
    return new Response("Webhook not configured", { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) return new Response("Missing stripe-signature header", { status: 400 });

  // The raw body, not a parsed one: the signature covers the exact bytes.
  const payload = await request.text();

  let event: Stripe.Event;
  try {
    event = parseWebhookEvent(payload, signature);
  } catch (error) {
    logger.warn(LogEvents.paymentFailed, {
      reason: "webhook signature verification failed",
      ...describeError(error),
    });
    return new Response("Invalid signature", { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object;

        /**
         * Delayed payment methods finish later: the session completes when the
         * shopper returns, but the money is not in yet. Those arrive as
         * `checkout.session.async_payment_succeeded`, which we do not subscribe
         * to — so the order stays awaiting payment until a payment is actually
         * confirmed, instead of being marked paid on a promise.
         */
        if (session.payment_status !== "paid") {
          logger.info(LogEvents.paymentSessionCreated, {
            sessionId: session.id,
            status: session.payment_status,
            note: "session completed, payment not settled yet",
          });
          break;
        }

        await settlePaidSession(session);
        break;
      }

      case "checkout.session.async_payment_failed":
      case "checkout.session.expired": {
        await settleAbandonedSession(event.data.object, event.type);
        break;
      }

      default:
        logger.debug("stripe.webhook_ignored", { type: event.type });
        break;
    }
  } catch (error) {
    logger.error(LogEvents.paymentFailed, {
      reason: "webhook handler failed",
      type: event.type,
      ...describeError(error),
    });
    return new Response("Webhook handler error", { status: 500 });
  }

  /**
   * Mail goes out after the response.
   *
   * The handler only wrote rows to the outbox (one insert each, deduped by
   * order reference). Sending happens here so Resend's latency — or an outage —
   * is never something Stripe waits on. If this instance dies first, the rows
   * stay pending and the cron sweep picks them up.
   */
  after(async () => {
    const drained = await drainOutbox({ limit: 10 });
    if (drained.sent > 0 || drained.failed > 0) {
      logger.info("email.outbox_drained", { ...drained });
    }
  });

  return Response.json({ received: true });
}

/**
 * The order id travels in the session metadata we set at creation. The payment
 * row is the fallback for a session created before metadata changed shape.
 */
async function orderIdFor(session: Stripe.Checkout.Session): Promise<string | null> {
  const fromMetadata = session.metadata?.orderId;
  if (fromMetadata) return fromMetadata;
  return getOrderIdForSession(session.id);
}

function paymentIntentIdOf(session: Stripe.Checkout.Session): string | null {
  const intent = session.payment_intent;
  if (!intent) return null;
  return typeof intent === "string" ? intent : intent.id;
}

async function settlePaidSession(session: Stripe.Checkout.Session): Promise<void> {
  const orderId = await orderIdFor(session);

  if (!orderId) {
    logger.error(LogEvents.paymentSucceeded, {
      reason: "no order id on session or payment row",
      sessionId: session.id,
    });
    return;
  }

  const paymentUpdated = await markPaymentSucceeded({
    sessionId: session.id,
    paymentIntentId: paymentIntentIdOf(session),
  });

  const orderUpdated = await markOrderPaid(orderId);

  logger.info(LogEvents.paymentSucceeded, {
    orderId,
    sessionId: session.id,
    amountCents: session.amount_total ?? null,
    duplicateDelivery: !paymentUpdated,
  });

  revalidatePath("/admin/orders");
  revalidatePath("/admin");

  const reference = session.metadata?.reference;
  if (reference) revalidatePath(`/orders/${reference}`);

  if (!orderUpdated) {
    logger.warn(LogEvents.orderStatusChanged, {
      orderId,
      note: "order was not awaiting payment, status left as it was",
    });
    return;
  }

  await queueOrderEmails(orderId, "confirmed");
}

async function settleAbandonedSession(
  session: Stripe.Checkout.Session,
  reason: string,
): Promise<void> {
  const orderId = await orderIdFor(session);

  await markPaymentFailed({ sessionId: session.id, reason });

  if (!orderId) {
    logger.warn(LogEvents.paymentFailed, {
      reason: "abandoned session without an order id",
      sessionId: session.id,
      event: reason,
    });
    return;
  }

  // Reserved stock only goes back if this order had not been paid in the
  // meantime — `cancelOrderAndRestock` refuses to touch a paid order.
  const cancelled = await cancelOrderAndRestock(orderId);

  logger.info(cancelled ? LogEvents.orderCancelled : LogEvents.paymentFailed, {
    orderId,
    sessionId: session.id,
    trigger: reason,
    stockRestored: cancelled,
  });

  revalidatePath("/admin/orders");
  revalidatePath("/admin");

  const reference = session.metadata?.reference;
  if (reference) revalidatePath(`/orders/${reference}`);

  if (cancelled) await queueOrderEmails(orderId, "cancelled");
}

/**
 * Write the customer mail (and, for a sale, the owner alert) into the outbox.
 *
 * Failures here are logged, never thrown: the order is already in the right
 * state and Stripe must still get its 200. The row's dedupe key means a retried
 * event cannot send a second receipt.
 */
async function queueOrderEmails(orderId: string, kind: "confirmed" | "cancelled"): Promise<void> {
  try {
    const order = await getOrderById(orderId);
    if (!order) {
      logger.warn("email.order_not_found", { orderId, kind });
      return;
    }

    if (kind === "cancelled") {
      await queueOrderCancelled(order);
      return;
    }

    await queueOrderConfirmed(order);

    const owner = adminContactEmail();
    if (owner) await queueOwnerNewOrder(order, owner);
  } catch (error) {
    logger.error("email.order_notification_failed", {
      orderId,
      kind,
      ...describeError(error),
    });
  }
}