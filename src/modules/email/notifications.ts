import { formatPrice } from "@/shared/site";
import { enqueueEmail } from "./outbox";
import {
  orderCancelledEmail,
  orderConfirmedEmail,
  ownerNewOrderEmail,
  passwordResetEmail,
  verificationEmail,
  type OrderEmailData,
} from "./templates";

/**
 * Module / email — notifications
 * ------------------------------
 * The named messages the app sends, each with its own dedupe key. Keeping the
 * keys here (rather than at the call sites) is what makes "the same order can't
 * produce two receipts" true even when two different code paths both think they
 * detected a paid order.
 *
 * The order data is passed in, never looked up here: this module knows nothing
 * about the orders tables, so the webhook route stays the one place that wires
 * a payment event to an order.
 */

export function queueVerificationEmail({
  to,
  url,
  token,
}: {
  to: string;
  url: string;
  token: string;
}): Promise<boolean> {
  const content = verificationEmail({ url });
  return enqueueEmail({ dedupeKey: `verify-email:${token}`, to, ...content });
}

export function queuePasswordResetEmail({
  to,
  url,
  token,
  name,
}: {
  to: string;
  url: string;
  token: string;
  name: string;
}): Promise<boolean> {
  const content = passwordResetEmail({ url, name });
  return enqueueEmail({ dedupeKey: `password-reset:${token}`, to, ...content });
}

export function queueOrderConfirmed(order: OrderEmailData): Promise<boolean> {
  return enqueueEmail({
    dedupeKey: `order-confirmation:${order.reference}`,
    to: order.email,
    ...orderConfirmedEmail(order),
  });
}

export function queueOrderCancelled(order: OrderEmailData): Promise<boolean> {
  return enqueueEmail({
    dedupeKey: `order-cancelled:${order.reference}`,
    to: order.email,
    ...orderCancelledEmail(order),
  });
}

/** The "you made a sale" mail. Goes to the first address in ADMIN_EMAILS. */
export function queueOwnerNewOrder(order: OrderEmailData, ownerEmail: string): Promise<boolean> {
  return enqueueEmail({
    dedupeKey: `owner-new-order:${order.reference}`,
    to: ownerEmail,
    ...ownerNewOrderEmail(order),
  });
}

/** Subject line helper for logs/tests without building the whole template. */
export function paidOrderSubject(order: OrderEmailData): string {
  return `New paid order ${order.reference} · ${formatPrice(order.totalCents)}`;
}
