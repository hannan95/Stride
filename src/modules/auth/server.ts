import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { db } from "@/shared/db";
import { deploymentOrigins, serverEnv } from "@/shared/env";
import { account, session, user, verification } from "./schema";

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

const trustedOrigins = Array.from(new Set([...configuredOrigins, ...developmentOrigins]));

export const auth = betterAuth({
  baseURL: serverEnv.BETTER_AUTH_URL,
  trustedOrigins,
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
