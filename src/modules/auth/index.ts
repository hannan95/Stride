/**
 * Module / auth — public surface
 * ------------------------------
 * Everything outside this module goes through this file. Server instance and
 * session helpers on the server, `auth/client.ts` in the browser.
 */
export { auth, getCurrentSession, requireUser, type AuthSession } from "./server";
export { account, session, user, verification, type Session, type User } from "./schema";
export { AUTH_ERRORS } from "./errors";
