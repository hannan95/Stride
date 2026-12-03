import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { db } from "@/shared/db";
import { deploymentOrigins, serverEnv } from "@/shared/env";
import { account, session, user, verification } from "./schema";
import { deliverPasswordResetEmail, deliverVerificationEmail } from "./verification";

/**
 * Module / auth — server instance
 * -------------------------------
 * Better Auth owns the session crypto, password hashing and cookie handling;
 * we own the tables (see ./schema.ts) and the Postgres they live in.
 *
 * `nextCookies()` must be the *last* plugin: it lets Server Actions set the
 * session cookie, which plain route handlers can't do in the App Router.
 */

/**
 * Origins allowed to call the auth API.
 *
 * Production trusts the configured public origin, plus whatever host Vercel gave
 * this deployment (preview URL / production domain). Without those extra hosts
 * signing in from a preview deployment or a newly added custom domain fails with
 * "Invalid origin" even though the app is deployed correctly.
 *
 * Development adds both loopback spellings, because `localhost` and `127.0.0.1`
 * are different origins to a browser and signing in from whichever one is in the
 * address bar would otherwise fail with the same error.
 */
const configuredOrigins = [
  serverEnv.BETTER_AUTH_URL,
  serverEnv.NEXT_PUBLIC_APP_URL ?? "",
  ...deploymentOrigins,
].filter((origin) => origin.length > 0);

const developmentOrigins =
  serverEnv.NODE_ENV === "production" ? [] : ["http://localhost:3000", "http://127.0.0.1:3000"];

const trustOrigins = Array.from(new Set([...configuredOrigins, ...developmentOrigins]));

/**
 * The origin the request actually arrived on, derived from its own headers.
 *
 * Better Auth always trusts the configured `baseURL`, so a deployment inherits
 * whatever `BETTER_AUTH_URL` happens to hold. When that value is stale — an old
 * preview URL, a domain that was never added, a trailing path — every sign-in
 * and sign-up on the live domain dies with "Invalid origin" even though the app
 * and the database are fine. There is no way to see that value from the code,
 * so the fix is to stop depending on it: trust the host this request reached us
 * on as well.
 *
 * This cannot weaken the check. The browser reports the origin of the page that
 * made the request, so a request from another site names that other site and is
 * still rejected — same-origin is exactly what the protection is for.
 */
function requestOrigin(request?: Request): string[] {
  if (!request) return [];

  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host"))
    ?.split(",")[0]
    ?.trim();
  if (!host) return [];

  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const isLocal = host.startsWith("localhost") || host.startsWith("127.0.0.1");

  return [`${forwardedProto || (isLocal ? "http" : "https")}://${host}`];
}

export const auth = betterAuth({
  baseURL: serverEnv.BETTER_AUTH_URL,
  trustedOrigins: (request) => [...trustOrigins, ...requestOrigin(request)],
  secret: serverEnv.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user, session, account, verification },
  }),
  emailAndPassword: {
    enabled: true,
    // Signing up logs you in immediately — one less step before the cart matters.
    autoSignIn: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    // One hour is long enough for a real inbox and short enough that a leaked
    // link is not a lasting key to the account.
    resetPasswordTokenExpiresIn: 60 * 60,
    /**
     * Password reset.
     *
     * Better Auth generates the token and the `/api/auth/reset-password/<token>`
     * link, redirects it to `/reset-password?token=…`, and verifies the token
     * again when the new password is set. This hook only delivers the mail — and
     * it always answers the same way, so the form can't be used to find out
     * which addresses have accounts.
     */
    sendResetPassword: async ({ user: recipient, url, token }) => {
      await deliverPasswordResetEmail({
        to: recipient.email,
        name: recipient.name,
        url,
        token,
      });
    },
  },
  /**
   * Email verification.
   *
   * Better Auth mints the token and handles the link (`/api/auth/verify-email`);
   * all this config supplies is the delivery. Shoppers are *not* blocked from
   * signing in while unverified (`requireEmailVerification` stays off) — the bag
   * and checkout should never wait on an email. Verification matters in exactly
   * one place: the admin panel, see `isAdminAccount` below.
   */
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60 * 24,
    sendVerificationEmail: async ({ user: recipient, url, token }) => {
      await deliverVerificationEmail({ to: recipient.email, url, token });
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 days
    updateAge: 60 * 60 * 24, // refresh the expiry once a day
  },
  plugins: [nextCookies()],
});

export type AuthSession = typeof auth.$Infer.Session;

/**
 * The current session, or null. Server-only: reads the request cookies.
 * Never trust a user id passed up from the client — always resolve it here.
 */
export async function getCurrentSession(): Promise<AuthSession | null> {
  return auth.api.getSession({ headers: await headers() });
}

/** For pages and actions that must have a signed-in user. */
export async function requireUser() {
  const currentSession = await getCurrentSession();
  if (!currentSession) {
    throw new Error("UNAUTHENTICATED");
  }
  return currentSession.user;
}

/**
 * Admin access
 * ------------
 * There is no `is_admin` column to hand-edit: the people who may run the store
 * are named in the `ADMIN_EMAILS` environment variable (comma separated). That
 * keeps authority in configuration the owner controls, not in a database row a
 * signed-in shopper could somehow reach.
 *
 * The account still has to exist and be signed in — this only answers "is this
 * email on the list", never "let them in".
 */
const adminEmails = (serverEnv.ADMIN_EMAILS ?? "")
  .split(",")
  .map((email) => email.trim().toLowerCase())
  .filter((email) => email.length > 0);

/**
 * The first address in `ADMIN_EMAILS`, or null.
 *
 * Used for the "you made a sale" mail. It is the owner's own address, so it is
 * a destination only — never a permission check (that is `isAdminAccount`).
 */
export function adminContactEmail(): string | null {
  return adminEmails[0] ?? null;
}

/** Is this address named in `ADMIN_EMAILS`? List membership only — not access. */
export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email || adminEmails.length === 0) return false;
  return adminEmails.includes(email.trim().toLowerCase());
}

/**
 * The account type the admin panel actually trusts.
 *
 * An address on the list is not enough, because anybody can type it into
 * "Create account". Signing up with `ADMIN_EMAILS`' address and immediately
 * having the panel would mean the first stranger to guess the email owns the
 * store — and it would also squat the address, since Better Auth refuses a
 * second account with the same email. So access additionally requires
 * `emailVerified`, a flag only Better Auth sets after the link it mailed to that
 * address is opened. Whoever can open that link is the person who owns it; a
 * stranger who registers the email stays outside.
 *
 * This is fail-closed in every direction: no session, no list entry, or no
 * verification all mean "not an admin".
 */
export function isAdminAccount(
  user: { email?: string | null; emailVerified?: boolean | null } | null | undefined,
): boolean {
  return isAdminEmail(user?.email) && user?.emailVerified === true;
}

/** For pages and layouts: render the panel only for a verified administrator. */
export async function isCurrentUserAdmin(): Promise<boolean> {
  const currentSession = await getCurrentSession();
  return isAdminAccount(currentSession?.user);
}

/**
 * For Server Actions: throw instead of rendering.
 *
 * A Server Action is a public endpoint — the button being hidden protects
 * nothing, so every admin mutation starts here before touching the database.
 */
export async function assertAdmin() {
  const currentSession = await getCurrentSession();
  if (!currentSession || !isAdminAccount(currentSession.user)) {
    throw new Error("FORBIDDEN: admin access required");
  }
  return currentSession.user;
}
