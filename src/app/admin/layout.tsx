import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isCurrentUserAdmin } from "@/modules/auth";

/**
 * Admin shell.
 *
 * The guard is here, not in each page: the whole panel is one decision — is this
 * session's email in ADMIN_EMAILS? Anyone else gets a 404, so the panel's
 * existence isn't advertised either.
 *
 * `children` is only rendered after that check passes, so no admin query runs
 * for a visitor who isn't allowed to see it. Reading the session is dynamic, so
 * the shell sits behind <Suspense> and the rest of the app stays prerenderable.
 */

export const metadata = { title: "Admin" };

const adminNav = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/products", label: "Products" },
  { href: "/admin/orders", label: "Orders" },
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
  if (!(await isCurrentUserAdmin())) notFound();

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
