"use client";

import { useState, useTransition } from "react";
import { authClient } from "@/modules/auth/client";

/**
 * Ask for a reset link.
 *
 * Client-side because Better Auth exposes it over its own API route. The
 * "sent" state is shown even if the address is unknown — the server answers the
 * same way on purpose, and a different message here would leak which addresses
 * have accounts.
 *
 * `redirectTo` is where the emailed link lands after Better Auth validates the
 * token: `/reset-password?token=…`.
 */
export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(formData: FormData) {
    const email = String(formData.get("email") ?? "").trim();
    setError(null);

    startTransition(async () => {
      try {
        const result = await authClient.requestPasswordReset({
          email,
          redirectTo: "/reset-password",
        });

        if (result.error) {
          setError(result.error.message ?? "That didn't work. Try again in a moment.");
          return;
        }

        setSent(true);
      } catch {
        setError("Could not reach the auth server. Check your connection and try again.");
      }
    });
  }

  if (sent) {
    return (
      <div className="mt-8 rounded-2xl border border-ink/10 p-6">
        <p className="text-sm font-semibold">Check your email</p>
        <p className="mt-2 text-sm text-muted">
          If that address has an account, a link is on its way. It expires in an hour and can be
          used once.
        </p>
        <p className="mt-3 text-xs text-muted">
          Nothing arrived? Check spam, then try again — the link is only sent when the address
          exists.
        </p>
      </div>
    );
  }

  return (
    <form action={onSubmit} className="mt-8 space-y-4">
      <label className="block">
        <span className="text-xs font-semibold tracking-[0.12em] text-muted uppercase">Email</span>
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          className="mt-1 w-full rounded-xl border border-ink/15 bg-white px-4 py-3 text-sm outline-none focus:border-ink"
        />
      </label>

      {error ? (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-full bg-ink px-6 py-3.5 text-sm font-bold text-paper disabled:opacity-50"
      >
        {pending ? "Sending…" : "Email me a link"}
      </button>
    </form>
  );
}
