import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  emailDeliveryConfigured,
  getCurrentSession,
  isAdminAccount,
  isAdminEmail,
} from "@/modules/auth";
import { resendVerificationEmail } from "@/modules/auth/actions";
import { noIndex } from "@/shared/seo";

/**
 * Admin shell.
 *
 * The guard is here, not in each page: the whole panel is one decision — is this
 * a signed-in account whose address is in ADMIN_EMAILS *and* has been verified?
 * Anyone else gets a 404, so the panel's existence isn't advertised either.
 *
 * Verification is what makes the email check meaningful. Without it, typing the
 * admin address into "Create account" would hand over the store — and would also
 * squat the address, because Better Auth won't create a second account for the
 * same email. A stranger who registers it stops at this gate (see
 * VerifyEmailGate) and never reaches the panel.
 *
 * `children` is only rendered after that check passes, so no admin query runs
 * for a visitor who isn't allowed to see it. Reading the session is dynamic, so
 * the shell sits behind <Suspense> and the rest of the app stays prerenderable.
 */

// The panel returns 404 to everyone else, and must not be indexed either way.
export const metadata = { title: "Admin", robots: noIndex };

const adminNav = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/products", label: "Products" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/analytics", label: "Analytics" },
  { href: "/admin/users", label: "Accounts" },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={<p className="mx-auto max-w-6xl px-5 py-16 text-sm text-muted">Checking access…</p>}
    >
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}

async function AdminShell({ children }: { children: React.ReactNode }) {
  const session = await getCurrentSession();

  if (!session) notFound();

  if (!isAdminAccount(session.user)) {
    // On the list but unverified: say so instead of a bare 404, so the owner
    // isn't locked out by their own gate. Nothing from the panel renders here.
    if (!isAdminEmail(session.user.email)) notFound();
    return <VerifyEmailGate email={session.user.email} />;
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ink/10 pb-5">
        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-muted uppercase">
            Store admin
          </p>
          <h1 className="mt-1 text-2xl font-black tracking-tight">Control room</h1>
        </div>
        <Link href="/" className="text-sm font-semibold underline underline-offset-4">
          View storefront
        </Link>
      </div>

      <nav className="mt-5 flex flex-wrap gap-2 text-sm font-semibold">
        {adminNav.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded-full border border-ink/15 px-4 py-2 transition-colors hover:bg-paper-dim"
          >
            {item.label}
          </Link>
        ))}
      </nav>

      <div className="mt-8">{children}</div>
    </div>
  );
}

function VerifyEmailGate({ email }: { email: string }) {
  return (
    <div className="mx-auto max-w-md px-5 py-16">
      <h1 className="text-3xl font-black tracking-tight">Verify your email first</h1>
      <p className="mt-3 text-sm text-muted">
        <span className="font-semibold text-ink">{email}</span> is listed in{" "}
        <code className="font-mono text-xs">ADMIN_EMAILS</code>, but the address has not been
        confirmed yet. The panel stays closed until it is — that is what stops anyone else who
        types this email into “Create account” from taking the store.
      </p>

      <form action={resendVerificationEmail} className="mt-6">
        <input type="hidden" name="redirectTo" value="/admin" />
        <button
          type="submit"
          className="w-full rounded-full bg-ink px-6 py-3.5 text-sm font-bold text-paper"
        >
          Email me a verification link
        </button>
      </form>

      <p className="mt-4 text-xs text-muted">
        The link expires after 24 hours.{" "}
        {emailDeliveryConfigured
          ? "It is sent to the address above."
          : "No email provider is configured (RESEND_API_KEY), so the link is written to the server log instead — Vercel → this deployment → Logs, event auth.verification_link_undelivered."}
      </p>
    </div>
  );
}
