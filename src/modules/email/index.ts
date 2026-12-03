/**
 * Module / email — public surface
 * -------------------------------
 * Callers enqueue; the drain runs after the response or from the cron sweep.
 * Schema is exported so `shared/db/schema.ts` can hand it to Drizzle Kit.
 */
export { emailOutbox, emailStatusEnum, type EmailOutboxRow, type EmailStatus } from "./schema";
export {
  drainOutbox,
  enqueueEmail,
  type DrainResult,
  type EnqueueInput,
} from "./outbox";
export { emailDeliveryConfigured, sendEmail } from "./transport";
export {
  queueOrderCancelled,
  queueOrderConfirmed,
  queueOwnerNewOrder,
  queuePasswordResetEmail,
  queueVerificationEmail,
} from "./notifications";
export {
  passwordResetEmail,
  orderCancelledEmail,
  orderConfirmedEmail,
  ownerNewOrderEmail,
  verificationEmail,
  type EmailContent,
  type OrderEmailData,
  type OrderEmailItem,
} from "./templates";
