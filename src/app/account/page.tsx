import Link from "next/link";
import { Suspense } from "react";
import { emailDeliveryConfigured, getCurrentSession, isAdminAccount } from "@/modules/auth";
import { resendVerificationEmail } from "@/modules/auth/actions";
import { listOrdersForUser, orderStatusLabel } from "@/modules/orders";
import { noIndex } from "@/shared/seo";
import { formatPrice } from "@/shared/site";
import { AuthForm } from "./auth-form";
import { SignOutButton } from "./sign-out-button";

/**
 * Account page.
 *
 * Server side it only asks one question: is there a session? The answer decides
 * between the signed-in panel and the auth form. Reading cookies is dynamic, so
 * the body sits behind <Suspense> and the page shell still prerenders.
 */

// Behind a session; nothing here belongs in a search result.
export const metadata = { title: "Account", robots: noIndex };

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
  const orders = await listOrdersForUser(session.user.id);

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
              : verifyStatus === "logged"
                ? "No email provider is configured on this deployment, so the link was written to the server log instead (Vercel → this deployment → Logs, event auth.verification_link_undelivered)."
                : verifyStatus === "failed"
                ? "The link could not be sent. Try again in a moment."
                : verifyStatus === "already"
                  ? "This address is already confirmed."
                  : "Shopping works either way. The store admin panel needs a confirmed address."}
          </p>
          {emailDeliveryConfigured ? null : (
            <p className="mt-3 rounded-xl bg-paper-dim px-4 py-3 text-xs text-muted">
              Email delivery is off: without <code className="font-mono">RESEND_API_KEY</code> the
              link only appears in the server log.
            </p>
          )}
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

        {orders.length === 0 ? (
          <p className="mt-1 text-sm text-muted">No orders yet. Anything you buy shows up here.</p>
        ) : (
          <ul className="mt-3 divide-y divide-ink/10 border-t border-ink/10">
            {orders.map((order) => (
              <li key={order.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <Link
                    href={`/orders/${order.reference}`}
                    className="font-mono font-semibold underline-offset-4 hover:underline"
                  >
                    {order.reference}
                  </Link>
                  <p className="text-xs text-muted">
                    {new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(
                      order.createdAt,
                    )}{" "}
                    · {orderStatusLabel(order.status)} · {order.itemCount}{" "}
                    {order.itemCount === 1 ? "item" : "items"}
                  </p>
                </div>
                <span className="tabular shrink-0 font-semibold">
                  {formatPrice(order.totalCents)}
                </span>
              </li>
            ))}
          </ul>
        )}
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
