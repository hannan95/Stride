import Link from "next/link";
import { Suspense } from "react";
import { getCartItemCount } from "@/modules/cart";
import { getCurrentSession } from "@/modules/auth";
import { mainNav, site } from "@/shared/site";

/**
 * Shared / ui / site-header
 * -------------------------
 * The shell renders instantly; the two pieces of per-request state (bag count,
 * signed-in name) stream in behind their own Suspense boundaries. That keeps the
 * header out of the dynamic path for everything that doesn't need it.
 */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-ink/10 bg-paper/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-5">
        <Link href="/" className="text-xl font-black tracking-[0.28em] uppercase">
          {site.name}
        </Link>

        <nav aria-label="Categories" className="hidden items-center gap-6 md:flex">
          {mainNav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-ink/70 transition-colors hover:text-ink"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-5 text-sm font-medium">
          <Link href="/cart" className="text-ink/70 transition-colors hover:text-ink">
            Cart
            <Suspense fallback={null}>
              <CartBadge />
            </Suspense>
          </Link>
          <Link
            href="/account"
            className="rounded-full bg-ink px-4 py-2 text-paper transition-opacity hover:opacity-85"
          >
            <Suspense fallback="Account">
              <AccountLabel />
            </Suspense>
          </Link>
        </div>
      </div>
    </header>
  );
}

async function CartBadge() {
  const count = await getCartItemCount();
  if (count === 0) return null;

  return (
    <span className="tabular ml-1.5 rounded-full bg-volt px-1.5 py-0.5 text-[11px] font-bold text-ink">
      {count}
    </span>
  );
}

async function AccountLabel() {
  const session = await getCurrentSession();
  // `name` is settable to an empty string, so splitting it can produce an
  // undefined first word — fall back rather than render nothing in the button.
  const firstName = session?.user.name?.trim().split(" ")[0];
  return <>{firstName && firstName.length > 0 ? firstName : "Account"}</>;
}
