import Link from "next/link";
import { site } from "@/shared/site";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-ink/10 bg-ink text-paper">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2">
          <p className="text-lg font-black tracking-[0.28em] uppercase">{site.name}</p>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-paper/60">
            {site.description}
          </p>
        </div>

        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-paper/40 uppercase">Shop</p>
          <ul className="mt-4 space-y-2 text-sm text-paper/75">
            <li>
              <Link href="/products?category=running" className="hover:text-volt">
                Running
              </Link>
            </li>
            <li>
              <Link href="/products?category=trail" className="hover:text-volt">
                Trail
              </Link>
            </li>
            <li>
              <Link href="/products?category=lifestyle" className="hover:text-volt">
                Lifestyle
              </Link>
            </li>
            <li>
              <Link href="/products" className="hover:text-volt">
                All shoes
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-paper/40 uppercase">Help</p>
          <ul className="mt-4 space-y-2 text-sm text-paper/75">
            <li>
              <Link href="/refund-policy" className="hover:text-volt">
                Shipping &amp; returns
              </Link>
            </li>
            <li>
              <Link href="/privacy" className="hover:text-volt">
                Privacy policy
              </Link>
            </li>
            <li>Size guide</li>
            <li>Contact</li>
          </ul>
        </div>
      </div>

      <div className="border-t border-paper/10">
        <p className="mx-auto max-w-6xl px-5 py-6 text-xs text-paper/40">
          © {site.name}. A demo store — no real orders are shipped.
        </p>
      </div>
    </footer>
  );
}
