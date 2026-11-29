"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { authClient } from "@/modules/auth/client";

/**
 * Sign out is a POST to Better Auth, so it can't be a plain <a href>. Client
 * component, one job: clear the session, then re-render the server tree.
 */
export function SignOutButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      onClick={async () => {
        await authClient.signOut();
        startTransition(() => router.refresh());
      }}
      className="rounded-full border border-ink/15 px-5 py-3 text-sm font-semibold disabled:opacity-50"
    >
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}
