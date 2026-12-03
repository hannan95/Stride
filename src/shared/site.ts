/**
 * Shared / site
 * -------------
 * Branding and copy constants. Client-safe: this file never reads server-only
 * environment variables, so it can be imported from any component.
 */

export const site = {
  name: "STRIDE",
  tagline: "Built for the miles you haven't run yet.",
  description:
    "STRIDE makes running, trail, training and lifestyle sneakers in small runs, with a size run that actually fits real feet.",
  url: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  currency: "usd",
  /**
   * The address shown on the policy pages. `.example` is reserved and can never
   * be a real inbox — replace it with a monitored address before selling.
   */
  supportEmail: "hello@stride.example",
} as const;

export const mainNav = [
  { href: "/products?category=running", label: "Running" },
  { href: "/products?category=trail", label: "Trail" },
  { href: "/products?category=lifestyle", label: "Lifestyle" },
  { href: "/products?category=training", label: "Training" },
  { href: "/products", label: "All Shoes" },
] as const;

/** Cents -> "$124.00" (and "$124" when the cents are zero). */
export function formatPrice(cents: number, currency: string = site.currency): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

/** US sizes are shown without a trailing `.0` ("9", not "9.0"). */
export function formatSize(size: number): string {
  return Number.isInteger(size) ? String(size) : size.toFixed(1);
}
