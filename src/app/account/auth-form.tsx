"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { authClient } from "@/modules/auth/client";
import { syncCartForSession } from "@/modules/cart/actions";

/**
 * Sign in / sign up.
 *
 * Client-side because Better Auth talks to its own API route and needs the
 * returned cookie set in the browser. On success we `router.refresh()` so the
 * server components (header, account panel) re-render with the new session.
 */

type Mode = "sign-in" | "sign-up";

export function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("sign-in");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(formData: FormData) {
    setError(null);

    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    const name = String(formData.get("name") ?? "").trim();

    /**
     * The whole round trip runs inside the transition, not just the refresh.
     *
     * `pending` is what disables the submit button, so awaiting outside the
     * transition left the button live while the request was in flight — a second
     * click posted a second sign-up, which races itself and surfaces "email
     * already taken" for the account the first click just created.
     */
    startTransition(async () => {
      // Better Auth *returns* { error } for rejected credentials but *throws* on a
      // transport failure (blocked CORS, server down). Both have to be handled or
      // the whole page falls into the error boundary.
      let result: { error?: { message?: string } | null };

      try {
        result =
          mode === "sign-up"
            ? await authClient.signUp.email({ email, password, name })
            : await authClient.signIn.email({ email, password });
      } catch (cause) {
        setError(
          cause instanceof Error
            ? `Could not reach the auth server (${cause.message}).`
            : "Could not reach the auth server.",
        );
        return;
      }

      if (result.error) {
        setError(result.error.message ?? "That didn't work. Check your details and try again.");
        return;
      }

      /**
       * Claim (or recover) the bag before the server tree re-renders. A guest
       * cart filled before signing in is merged into the account's cart, and a
       * shopper signing back in on a browser whose cart cookie was cleared gets
       * the cookie back — otherwise the bag looks empty until the next add.
       */
      await syncCartForSession();
      router.refresh();
    });
  }

  return (
    <div className="mt-8">
      <div className="flex rounded-full bg-paper-dim p-1 text-sm font-semibold">
        {(["sign-in", "sign-up"] as const).map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => {
              setMode(option);
              setError(null);
            }}
            className={`flex-1 rounded-full py-2 transition-colors ${
              mode === option ? "bg-ink text-paper" : "text-ink/60"
            }`}
          >
            {option === "sign-in" ? "Sign in" : "Create account"}
          </button>
        ))}
      </div>

      <form action={onSubmit} className="mt-6 space-y-3">
        {mode === "sign-up" ? (
          <Field label="Name" name="name" type="text" autoComplete="name" required />
        ) : null}

        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
          required
          minLength={8}
        />

        {error ? (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
        ) : null}

        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-full bg-ink px-6 py-3.5 text-sm font-bold text-paper disabled:opacity-50"
        >
          {pending ? "One moment…" : mode === "sign-in" ? "Sign in" : "Create account"}
        </button>
      </form>

      {mode === "sign-in" ? (
        <p className="mt-4 text-xs">
          <Link href="/forgot-password" className="text-muted underline underline-offset-4">
            Forgot your password?
          </Link>
        </p>
      ) : null}

      <p className="mt-4 text-xs text-muted">
        {mode === "sign-in"
          ? "No account yet? Switch to Create account."
          : "Passwords are hashed by Better Auth and stored in your Postgres."}
      </p>
    </div>
  );
}

function Field({
  label,
  name,
  type,
  autoComplete,
  required,
  minLength,
}: {
  label: string;
  name: string;
  type: string;
  autoComplete?: string;
  required?: boolean;
  minLength?: number;
}) {
  return (
    <label className="block">
      <span className="text-xs font-semibold tracking-[0.12em] text-muted uppercase">{label}</span>
      <input
        name={name}
        type={type}
        autoComplete={autoComplete}
        required={required}
        minLength={minLength}
        className="mt-1 w-full rounded-xl border border-ink/15 bg-white px-4 py-3 text-sm outline-none focus:border-ink"
      />
    </label>
  );
}
