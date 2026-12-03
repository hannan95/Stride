"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { authClient } from "@/modules/auth/client";

/**
 * Save the new password.
 *
 * The confirmation field is checked in the browser purely for typing mistakes;
 * the token is verified by Better Auth on the server, which is what actually
 * authorises the change.
 */
export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(formData: FormData) {
    const password = String(formData.get("password") ?? "");
    const confirm = String(formData.get("confirm") ?? "");
    setError(null);

    if (password !== confirm) {
      setError("Those passwords don't match.");
      return;
    }

    startTransition(async () => {
      try {
        const result = await authClient.resetPassword({ newPassword: password, token });

        if (result.error) {
          setError(
            result.error.message ??
              "That link is no longer valid. Request a new one and try again.",
          );
          return;
        }

        router.push("/account?reset=1");
        router.refresh();
      } catch {
        setError("Could not reach the auth server. Check your connection and try again.");
      }
    });
  }

  return (
    <form action={onSubmit} className="mt-4 space-y-4">
      <label className="block">
        <span className="text-xs font-semibold tracking-[0.12em] text-muted uppercase">
          New password
        </span>
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          className="mt-1 w-full rounded-xl border border-ink/15 bg-white px-4 py-3 text-sm outline-none focus:border-ink"
        />
      </label>

      <label className="block">
        <span className="text-xs font-semibold tracking-[0.12em] text-muted uppercase">
          Repeat password
        </span>
        <input
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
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
        {pending ? "Saving…" : "Save password"}
      </button>
    </form>
  );
}
