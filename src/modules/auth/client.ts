import { createAuthClient } from "better-auth/react";

/**
 * Module / auth — browser client
 * ------------------------------
 * Documented exception to the "modules expose index.ts only" rule: the browser
 * needs its own auth entry point, and `index.ts` pulls in the server instance
 * (and therefore the database).
 *
 * Deliberately no hardcoded `baseURL`: the client resolves the *current* origin
 * at runtime. Setting it to `http://localhost:3000` breaks the moment the app is
 * opened on `http://127.0.0.1:3000` (or a LAN address, or a preview URL), because
 * the auth POST becomes cross-origin and gets stopped by CORS. Same-origin is
 * both simpler and safer.
 *
 * This file must never import `./server.ts`, `@/shared/db` or `@/shared/env`.
 */
export const authClient = createAuthClient();

export const { signIn, signUp, signOut, useSession } = authClient;
