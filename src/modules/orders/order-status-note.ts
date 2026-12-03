import type { OrderDetail } from "./queries";

/**
 * Module / orders — status wording
 * --------------------------------
 * Turns an order plus the `?payment=` hint from the redirect into the banner on
 * the confirmation page.
 *
 * The hint is only ever a *hint*: it explains why the shopper is here, while
 * `order.status` — which only the signed Stripe webhook can change — decides
 * what is actually true. A crafted `?payment=return` therefore shows the real
 * status, not "paid".
 */

export interface StatusNote {
  tone: string;
  title: string;
  body: string;
}

const TONE = {
  success: "bg-volt/50",
  waiting: "bg-amber-50",
  quiet: "bg-paper-dim",
} as const;

export function statusFromQuery(order: OrderDetail, payment: string | null): StatusNote {
  switch (order.status) {
    case "paid":
    case "fulfilled":
      return {
        tone: TONE.success,
        title: "Payment received — thank you.",
        body: "We've emailed a receipt and your order is being packed. All sales are final — see our refund policy.",
      };

    case "cancelled":
      return {
        tone: TONE.quiet,
        title: "This order was cancelled.",
        body: "Nothing was charged. The reserved sizes went back on the shelf, so you can order again whenever you like.",
      };

    case "pending_payment":
      if (payment === "cancelled") {
        return {
          tone: TONE.waiting,
          title: "Payment cancelled.",
          body: "Your sizes are still reserved for now, and nothing was charged. Use the button below to pay, or leave it — the reservation is released automatically if it isn't paid.",
        };
      }

      if (payment === "unavailable") {
        return {
          tone: TONE.waiting,
          title: "We couldn't open the payment page.",
          body: "Your order is saved and nothing was charged. Try again with the button below.",
        };
      }

      if (payment === "not-configured") {
        return {
          tone: TONE.waiting,
          title: "Order saved — payment isn't switched on yet.",
          body: "This deployment has no payment provider configured, so nothing was charged. Once Stripe is connected you can come back to this page and pay.",
        };
      }

      return {
        tone: TONE.waiting,
        title: "Awaiting payment.",
        body: "We haven't received payment for this order yet. If you completed the payment, this page updates as soon as Stripe confirms it.",
      };
  }
}
