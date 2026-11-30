import { headers } from "next/headers";
import { serverEnv } from "@/shared/env";

/**
 * Shared / request-origin
 * -----------------------
 * The absolute origin of the request being handled, for places that must hand a
 * URL back to a third party — Stripe's `success_url` / `cancel_url` cannot be
 * relative.
 *
 * Why derive it from headers instead of `NEXT_PUBLIC_APP_URL`:
 *
 *  - The same deployment is reached on a production domain, on preview URLs and
 *    on localhost. A single configured value would send a shopper on a preview
 *    back to production, losing their order page.
 *  - `NEXT_PUBLIC_APP_URL` is often simply not set in hosting dashboards, and the
 *    fallback chain then quietly produces the wrong host.
 *
 * The headers are set by the platform's proxy (Vercel) or by the server itself,
 * so this is the host the browser actually used. Server-only: it reads the
 * request.
 */

const LOOPBACK_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

export async function currentOrigin(): Promise<string> {
  const headerList = await headers();

  const rawHost = headerList.get("x-forwarded-host") ?? headerList.get("host");
  const host = rawHost?.split(",")[0]?.trim();

  if (host) {
    const forwardedProto = headerList.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const isLoopback = LOOPBACK_HOSTS.some((loopback) => host.startsWith(loopback));
    const proto = forwardedProto ?? (isLoopback ? "http" : "https");
    return `${proto}://${host}`;
  }

  return serverEnv.NEXT_PUBLIC_APP_URL ?? serverEnv.BETTER_AUTH_URL;
}
