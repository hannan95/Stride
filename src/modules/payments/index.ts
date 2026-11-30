/**
 * Module / payments — public surface
 * ----------------------------------
 * Schema, the Stripe adapter and the payment-row writes. Payments never imports
 * orders: an order is just an opaque id here, and the webhook route handler is
 * the adapter that connects the two modules.
 */
export { paymentStatusEnum, payments, type Payment, type PaymentStatus } from "./schema";
export {
  createCheckoutSession,
  parseWebhookEvent,
  stripeConfigured,
  stripeWebhookConfigured,
  type CreateSessionInput,
  type StripeLineItem,
} from "./stripe";
export {
  getOrderIdForSession,
  markPaymentFailed,
  markPaymentSucceeded,
  recordPaymentAttempt,
} from "./store";
