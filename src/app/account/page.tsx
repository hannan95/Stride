import Link from "next/link";
import { Suspense } from "react";
import { getCurrentSession, isAdminAccount } from "@/modules/auth";
import { resendVerificationEmail } from "@/modules/auth/actions";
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

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function AccountPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto max-w-md px-5 py-16">
      <Suspense fallback={<p className="text-sm text-muted">Checking your session…</p>}>
        <AccountContents searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function AccountContents({ searchParams }: { searchParams: SearchParams }) {
  const [session, params] = await Promise.all([getCurrentSession(), searchParams]);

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

  const verifyStatus = typeof params.verify === "string" ? params.verify : null;
  const justVerified = params.verified === "1";

  return (
    <div>
      <h1 className="text-3xl font-black tracking-tight">Your account</h1>
      <div className="mt-8 rounded-2xl border border-ink/10 p-6">
        <p className="text-xs font-semibold tracking-[0.18em] text-muted uppercase">Signed in as</p>
        <p className="mt-2 text-lg font-semibold">{session.user.name}</p>
        <p className="text-sm text-muted">{session.user.email}</p>
      </div>

      {session.user.emailVerified ? (
        justVerified ? (
          <p className="mt-4 rounded-2xl bg-volt/40 px-5 py-4 text-sm font-semibold">
            Email verified — thank you.
          </p>
        ) : null
      ) : (
        <div className="mt-4 rounded-2xl border border-ink/10 p-6">
          <p className="text-sm font-semibold">Confirm your email</p>
          <p className="mt-1 text-sm text-muted">
            {verifyStatus === "sent"
              ? "Link sent — open it from your inbox to confirm this address."
              : verifyStatus === "failed"
                ? "The link could not be sent. Try again in a moment."
                : verifyStatus === "already"
                  ? "This address is already confirmed."
                  : "Shopping works either way. The store admin panel needs a confirmed address."}
          </p>
          <form action={resendVerificationEmail} className="mt-4">
            <input type="hidden" name="redirectTo" value="/account" />
            <button
              type="submit"
              className="rounded-full border border-ink/15 px-5 py-2.5 text-sm font-semibold transition-colors hover:bg-paper-dim"
            >
              Send verification link
            </button>
          </form>
        </div>
      )}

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
        {isAdminAccount(session.user) ? (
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
