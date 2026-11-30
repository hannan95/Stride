import Link from "next/link";
import { Suspense } from "react";
import { getCurrentSession, isAdminEmail } from "@/modules/auth";
import { AuthForm } from "./auth-form";
import { SignOutButton } from "./sign-out-button";

/**
 * Account page.
 *
 * Server side it only asks one question: is there a session? The answer decides
 * between the signed-in panel and the auth form. Reading cookies is dynamic, so
 * the body sits behind <Suspense> and the page shell still prerenders.
 */

export const metadata = { title: "Account" };

export default function AccountPage() {
  return (
    <div className="mx-auto max-w-md px-5 py-16">
      <Suspense fallback={<p className="text-sm text-muted">Checking your session…</p>}>
        <AccountContents />
      </Suspense>
    </div>
  );
}

async function AccountContents() {
  const session = await getCurrentSession();

  if (!session) {
    return (
      <div>
        <h1 className="text-3xl font-black tracking-tight">Sign in</h1>
        <p className="mt-2 text-sm text-muted">
          Save your bag across devices and keep track of your orders.
        </p>
        <AuthForm />
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-3xl font-black tracking-tight">Your account</h1>
      <div className="mt-8 rounded-2xl border border-ink/10 p-6">
        <p className="text-xs font-semibold tracking-[0.18em] text-muted uppercase">Signed in as</p>
        <p className="mt-2 text-lg font-semibold">{session.user.name}</p>
        <p className="text-sm text-muted">{session.user.email}</p>
      </div>

      <div className="mt-4 rounded-2xl border border-ink/10 p-6">
        <p className="text-sm font-semibold">Order history</p>
        <p className="mt-1 text-sm text-muted">
          No orders yet. Orders appear here once checkout is wired up.
        </p>
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          href="/cart"
          className="rounded-full bg-ink px-5 py-3 text-sm font-bold text-paper"
        >
          View bag
        </Link>
        {isAdminEmail(session.user.email) ? (
          <Link
            href="/admin"
            className="rounded-full bg-volt px-5 py-3 text-sm font-bold text-ink"
          >
            Store admin
          </Link>
        ) : null}
        <SignOutButton />
      </div>
    </div>
  );
}
