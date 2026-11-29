/**
 * Module / payments — public surface
 * ----------------------------------
 * Schema types now; the Stripe client, session creation and webhook handling
 * are added with the checkout pages. Payments never imports orders: the webhook
 * route handler wires the two together.
 */
export { paymentStatusEnum, payments, type Payment, type PaymentStatus } from "./schema";
