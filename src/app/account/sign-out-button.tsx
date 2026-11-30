"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { authClient } from "@/modules/auth/client";
import { clearCartCookie } from "@/modules/cart/actions";

/**
 * Sign out is a POST to Better Auth, so it can't be a plain <a href>. Client
 * component, one job: clear the session, then re-render the server tree.
 *
 * The cart cookie goes with the session. It points at a cart now stamped with
 * this user's id, and leaving it behind means the next person on this browser
 * opens their bag. The cart itself is untouched: signing back in finds it by
 * user id again.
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
        await clearCartCookie();
        startTransition(() => router.refresh());
      }}
      className="rounded-full border border-ink/15 px-5 py-3 text-sm font-semibold disabled:opacity-50"
    >
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}
