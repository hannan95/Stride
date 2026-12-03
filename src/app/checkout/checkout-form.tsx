"use client";

import Link from "next/link";
import { useActionState } from "react";
import { startCheckout } from "@/modules/orders/checkout-actions";
import { initialCheckoutState } from "@/modules/orders/types";

/**
 * Checkout form.
 *
 * A Client Component only because it needs `useActionState` to show the
 * server's validation error next to the button. Everything it submits is
 * untrusted; the action re-reads the bag and prices from Postgres.
 *
 * It is a plain <form action={...}> underneath, so it still submits without
 * JavaScript — the failure message just appears on the next render.
 */
export function CheckoutForm({
  defaultEmail,
  defaultName,
  paymentsReady,
}: {
  defaultEmail: string;
  defaultName: string;
  paymentsReady: boolean;
}) {
  const [state, formAction, pending] = useActionState(startCheckout, initialCheckoutState);

  return (
    <form action={formAction} className="space-y-5">
      <div className="space-y-4">
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={defaultEmail}
          hint="Your receipt and order updates go here."
        />
        <Field label="Full name" name="name" autoComplete="name" defaultValue={defaultName} />
        <Field label="Address" name="line1" autoComplete="address-line1" />
        <Field
          label="Apartment, suite (optional)"
          name="line2"
          autoComplete="address-line2"
          required={false}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="City" name="city" autoComplete="address-level2" />
          <Field label="Postcode" name="postalCode" autoComplete="postal-code" />
        </div>
        <Field label="Country" name="country" autoComplete="country-name" defaultValue="United States" />
      </div>

      {state.error ? (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          {state.error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-full bg-ink px-6 py-3 text-sm font-bold text-paper transition-opacity hover:opacity-85 disabled:opacity-50"
      >
        {pending ? "Reserving your sizes…" : paymentsReady ? "Continue to payment" : "Place order"}
      </button>

      <p className="text-center text-xs leading-relaxed text-muted">
        {paymentsReady
          ? "You'll pay on Stripe's secure page. While the store runs in test mode, use card 4242 4242 4242 4242 with any future expiry and any CVC — no money moves."
          : "No payment provider is configured on this deployment yet, so this saves the order and leaves it awaiting payment. Nothing is charged."}
      </p>

      <p className="text-center text-xs leading-relaxed text-muted">
        By continuing you agree to our{" "}
        <Link href="/refund-policy" className="underline underline-offset-4">
          no-refund policy
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="underline underline-offset-4">
          privacy policy
        </Link>
        .
      </p>
    </form>
  );
}

function Field({
  label,
  name,
  type = "text",
  autoComplete,
  defaultValue,
  hint,
  required = true,
}: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  defaultValue?: string;
  hint?: string;
  required?: boolean;
}) {
  const id = `checkout-${name}`;

  return (
    <div>
      <label htmlFor={id} className="text-xs font-semibold tracking-wide text-muted uppercase">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        required={required}
        autoComplete={autoComplete}
        defaultValue={defaultValue}
        className="mt-1.5 w-full rounded-xl border border-ink/15 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-ink"
      />
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}
