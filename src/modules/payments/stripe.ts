import Stripe from "stripe";
import { serverEnv } from "@/shared/env";

/**
 * Module / payments — Stripe adapter
 * ----------------------------------
 * Everything that talks to Stripe's API lives here, so the rest of the codebase
 * only ever sees plain data (`{ id, url }`) and never a Stripe type.
 *
 * Two independent switches, on purpose:
 *
 *  - `stripeConfigured` (secret key): checkout can *start* a payment.
 *  - `stripeWebhookConfigured` (signing secret): the site can *confirm* one.
 *
 * They are separate because they are pasted into two different dashboards at
 * two different times, and a shop running with only the first one should still
 * be able to create an order instead of throwing. Without either switch the
 * order is simply saved as `pending_payment`.
 */

/** Test-mode secret key (`sk_test_…`) — the only thing checkout needs. */
export const stripeConfigured = serverEnv.STRIPE_SECRET_KEY !== undefined;

/** Webhook signing secret (`whsec_…`) — what makes "paid" trustworthy. */
export const stripeWebhookConfigured = serverEnv.STRIPE_WEBHOOK_SECRET !== undefined;

/** How long a shopper may sit on Stripe's page before the order is released. */
const SESSION_LIFETIME_SECONDS = 60 * 60;

let cachedClient: Stripe | null = null;

/**
 * One client per process. The SDK is stateless apart from its HTTP agent, and
 * building it lazily means a deployment with no key still boots — it fails at
 * the moment someone tries to pay, which is the only moment it matters.
 */
function stripeClient(): Stripe {
  const secretKey = serverEnv.STRIPE_SECRET_KEY;
  if (!secretKey) throw new Error("STRIPE_SECRET_KEY is not set");

  cachedClient ??= new Stripe(secretKey, {
    appInfo: { name: "STRIDE", version: "0.1.0" },
    maxNetworkRetries: 2,
    timeout: 20_000,
  });

  return cachedClient;
}

export interface StripeLineItem {
  name: string;
  description: string;
  unitAmountCents: number;
  quantity: number;
}

export interface CreateSessionInput {
  orderId: string;
  reference: string;
  email: string;
  currency: string;
  lines: StripeLineItem[];
  successUrl: string;
  cancelUrl: string;
}

/**
 * Start a hosted Checkout session.
 *
 * Prices are sent as `price_data` rather than Stripe Price objects: the catalog
 * is the source of truth for money, and a Stripe Price id would be a second
 * copy of the price that can drift from it. The amount is always computed
 * server-side from the order snapshot, never accepted from the browser.
 */
export async function createCheckoutSession(
  input: CreateSessionInput,
): Promise<{ id: string; url: string }> {
  const session = await stripeClient().checkout.sessions.create({
    mode: "payment",
    // Stripe emails the receipt here, and the address cannot be edited on its
    // page — it is the one the order was placed with.
    customer_email: input.email,
    // Lets a human match a Stripe payment to an order in the dashboard.
    client_reference_id: input.reference,
    line_items: input.lines.map((line) => ({
      quantity: line.quantity,
      price_data: {
        currency: input.currency.toLowerCase(),
        unit_amount: line.unitAmountCents,
        product_data: {
          name: line.name,
          description: line.description,
        },
      },
    })),
    // The order id travels with the session so the webhook never has to guess
    // which order a payment belongs to. Repeated on the PaymentIntent because
    // that is what refunds and disputes are read from later.
    metadata: { orderId: input.orderId, reference: input.reference },
    payment_intent_data: {
      metadata: { orderId: input.orderId, reference: input.reference },
      description: `STRIDE order ${input.reference}`,
    },
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    // Abandoned checkouts release their reserved stock once the session dies,
    // through the `checkout.session.expired` webhook.
    expires_at: Math.floor(Date.now() / 1000) + SESSION_LIFETIME_SECONDS,
  });

  if (!session.url) throw new Error("Stripe returned a Checkout session without a URL");

  return { id: session.id, url: session.url };
}

/**
 * Verify a webhook delivery and return the event.
 *
 * The signature is what proves the request came from Stripe: anyone can POST to
 * a public URL, so an unverified body must never be allowed to mark an order
 * paid. Throws when the signature does not match (including a replayed/expired
 * timestamp), which the route handler turns into a 400.
 */
export function parseWebhookEvent(payload: string, signature: string): Stripe.Event {
  const secret = serverEnv.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new Error("STRIPE_WEBHOOK_SECRET is not set");

  return stripeClient().webhooks.constructEvent(payload, signature, secret);
}
