import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md px-5 py-24 text-center">
      <p className="text-xs font-semibold tracking-[0.2em] text-muted uppercase">404</p>
      <h1 className="mt-3 text-3xl font-black tracking-tight">We can&apos;t find that page</h1>
      <p className="mt-3 text-sm text-muted">
        The shoe may have sold out, or the link is wrong.
      </p>
      <Link
        href="/products"
        className="mt-8 inline-block rounded-full bg-ink px-6 py-3 text-sm font-bold text-paper"
      >
        Browse all shoes
      </Link>
    </div>
  );
}
