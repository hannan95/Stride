"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentSession } from "@/modules/auth";
import { getCartView } from "@/modules/cart";
import {
  createCheckoutSession,
  recordPaymentAttempt,
  stripeConfigured,
  type StripeLineItem,
} from "@/modules/payments";
import { describeError, LogEvents, logger } from "@/shared/logging";
import { currentOrigin } from "@/shared/request-origin";
import { placeOrder, type CheckoutAddress } from "./checkout";
import { getOrderByReference } from "./queries";
import type { CheckoutFormState } from "./types";

/**
 * Module / orders — checkout actions
 * ----------------------------------
 * Two Server Actions, both public endpoints, both deriving everything that
 * matters from the database rather than from the form:
 *
 *  - `startCheckout` reserves stock, writes the order, then sends the shopper
 *    to Stripe.
 *  - `payPendingOrder` starts a *new* Stripe session for an order that is still
 *    awaiting payment — the path back after someone cancels on Stripe's page or
 *    closes the tab. Without it their stock would sit reserved with no way to
 *    pay for it.
 *
 * Prices, totals and stock are never read from `formData`. The browser may only
 * choose *what* is bought (already in the bag) and *where* it goes.
 */

const addressSchema = z.object({
  email: z.email("must be a valid email address").max(200),
  name: z.string().trim().min(2, "must be at least 2 characters").max(120),
  line1: z.string().trim().min(3, "must be at least 3 characters").max(200),
  line2: z.preprocess(
    (value) => (typeof value === "string" && value.trim().length > 0 ? value.trim() : null),
    z.string().max(200).nullable(),
  ),
  city: z.string().trim().min(2, "must be at least 2 characters").max(120),
  postalCode: z.string().trim().min(2, "must be at least 2 characters").max(20),
  country: z.string().trim().min(2, "must be at least 2 characters").max(60),
});

/** Field name -> what the shopper sees, for the one-line validation message. */
const FIELD_LABELS: Record<string, string> = {
  email: "Email",
  name: "Full name",
  line1: "Address",
  line2: "Address line 2",
  city: "City",
  postalCode: "Postcode",
  country: "Country",
};

const referenceSchema = z.string().trim().min(6).max(24);

function validationMessage(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "Please check the delivery details.";

  const field = issue.path[0];
  const label = typeof field === "string" ? FIELD_LABELS[field] : undefined;
  return label ? `${label} ${issue.message}.` : "Please check the delivery details.";
}

/** Stripe line items from an order snapshot, shipping included as its own line. */
function linesForOrder(order: {
  items: { productName: string; size: string; unitPriceCents: number; quantity: number }[];
  shippingCents: number;
}): StripeLineItem[] {
  const lines: StripeLineItem[] = order.items.map((item) => ({
    name: item.productName,
    description: `Size ${item.size}`,
    unitAmountCents: item.unitPriceCents,
    quantity: item.quantity,
  }));

  if (order.shippingCents > 0) {
    lines.push({
      name: "Shipping",
      description: "Standard delivery",
      unitAmountCents: order.shippingCents,
      quantity: 1,
    });
  }

  return lines;
}

export async function startCheckout(
  _previous: CheckoutFormState,
  formData: FormData,
): Promise<CheckoutFormState> {
  const parsed = addressSchema.safeParse({
    email: formData.get("email"),
    name: formData.get("name"),
    line1: formData.get("line1"),
    line2: formData.get("line2"),
    city: formData.get("city"),
    postalCode: formData.get("postalCode"),
    country: formData.get("country"),
  });

  if (!parsed.success) return { error: validationMessage(parsed.error) };

  const address: CheckoutAddress = parsed.data;

  const [cart, session] = await Promise.all([getCartView(), getCurrentSession()]);

  if (!cart.id || cart.lines.length === 0) return { error: "Your bag is empty." };

  const placed = await placeOrder({
    cartId: cart.id,
    userId: session?.user.id ?? null,
    address,
  });

  if (!placed.ok) return { error: placed.error };

  const order = placed.order;

  logger.info(LogEvents.orderCreated, {
    orderId: order.id,
    reference: order.reference,
    totalCents: order.totalCents,
    units: placed.items.reduce((sum, item) => sum + item.quantity, 0),
    signedIn: session !== null,
  });

  // The bag is now empty and the header badge should say so on the next page.
  revalidatePath("/", "layout");

  const orderPath = `/orders/${order.reference}`;

  if (!stripeConfigured) {
    logger.warn(LogEvents.paymentSessionCreated, {
      orderId: order.id,
      reference: order.reference,
      reason: "STRIPE_SECRET_KEY is not set, so no payment session was created",
    });
    redirect(`${orderPath}?payment=not-configured`);
  }

  const origin = await currentOrigin();
  let checkoutUrl: string;

  try {
    const stripeSession = await createCheckoutSession({
      orderId: order.id,
      reference: order.reference,
      email: order.email,
      currency: order.currency,
      lines: linesForOrder({ items: placed.items, shippingCents: order.shippingCents }),
      successUrl: `${origin}${orderPath}?payment=return`,
      cancelUrl: `${origin}${orderPath}?payment=cancelled`,
    });

    // Written before the redirect: the webhook may arrive before the shopper
    // lands back on the confirmation page, and it needs a row to settle.
    await recordPaymentAttempt({
      orderId: order.id,
      sessionId: stripeSession.id,
      amountCents: order.totalCents,
      currency: order.currency,
    });

    checkoutUrl = stripeSession.url;

    logger.info(LogEvents.paymentSessionCreated, {
      orderId: order.id,
      reference: order.reference,
      sessionId: stripeSession.id,
      amountCents: order.totalCents,
    });
  } catch (error) {
    // The order stands; only the payment hand-off failed. The confirmation page
    // offers "Pay now", which retries with a fresh session.
    logger.error(LogEvents.paymentFailed, {
      orderId: order.id,
      reference: order.reference,
      reason: "could not create a Checkout session",
      ...describeError(error),
    });
    redirect(`${orderPath}?payment=unavailable`);
  }

  redirect(checkoutUrl);
}

/**
 * Start payment for an order that is still awaiting it.
 *
 * The order reference is the authorisation: it is the only thing the shopper
 * holds, it is random, and it was shown only to them. The order is re-read from
 * the database, so a forged form cannot ask to pay a different amount — there is
 * no amount in the form at all.
 */
export async function payPendingOrder(formData: FormData): Promise<void> {
  const parsed = referenceSchema.safeParse(formData.get("reference"));
  if (!parsed.success) redirect("/cart");

  const order = await getOrderByReference(parsed.data);
  if (!order) redirect("/cart");

  if (order.status !== "pending_payment") {
    redirect(`/orders/${order.reference}`);
  }

  if (!stripeConfigured) redirect(`/orders/${order.reference}?payment=not-configured`);

  const origin = await currentOrigin();
  const orderPath = `/orders/${order.reference}`;
  let checkoutUrl: string;

  try {
    const stripeSession = await createCheckoutSession({
      orderId: order.id,
      reference: order.reference,
      email: order.email,
      currency: order.currency,
      lines: linesForOrder(order),
      successUrl: `${origin}${orderPath}?payment=return`,
      cancelUrl: `${origin}${orderPath}?payment=cancelled`,
    });

    await recordPaymentAttempt({
      orderId: order.id,
      sessionId: stripeSession.id,
      amountCents: order.totalCents,
      currency: order.currency,
    });

    checkoutUrl = stripeSession.url;

    logger.info(LogEvents.paymentSessionCreated, {
      orderId: order.id,
      reference: order.reference,
      sessionId: stripeSession.id,
      retry: true,
    });
  } catch (error) {
    logger.error(LogEvents.paymentFailed, {
      orderId: order.id,
      reference: order.reference,
      reason: "could not create a Checkout session on retry",
      ...describeError(error),
    });
    redirect(`${orderPath}?payment=unavailable`);
  }

  redirect(checkoutUrl);
}
