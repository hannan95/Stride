import type { ReactNode } from "react";

/**
 * Shared / ui / legal
 * -------------------
 * The shell both policy pages use. One reading column, one heading scale, so
 * the privacy and refund pages can't drift apart in layout.
 *
 * These are plain server components: static copy, no data, no client JS.
 */

export function LegalPage({
  title,
  updated,
  intro,
  children,
}: {
  title: string;
  /** Human date the copy was last touched, e.g. "3 December 2026". */
  updated: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <article className="mx-auto max-w-2xl px-5 py-14">
      <p className="text-xs font-semibold tracking-[0.18em] text-muted uppercase">Policies</p>
      <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">{title}</h1>
      <p className="mt-2 text-xs text-muted">Last updated {updated}</p>

      <p className="mt-6 text-sm leading-relaxed text-ink/75">{intro}</p>

      <div className="mt-10 space-y-8">{children}</div>
    </article>
  );
}

export function LegalSection({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-sm font-bold">{heading}</h2>
      <div className="mt-2 space-y-3 text-sm leading-relaxed text-ink/75">{children}</div>
    </section>
  );
}

export function LegalList({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}
