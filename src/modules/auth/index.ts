/**
 * Module / auth — public surface
 * ------------------------------
 * Everything outside this module goes through this file. Server instance and
 * session helpers on the server, `auth/client.ts` in the browser.
 */
export {
  adminContactEmail,
  assertAdmin,
  auth,
  getCurrentSession,
  isAdminAccount,
  isAdminEmail,
  isCurrentUserAdmin,
  requireUser,
  type AuthSession,
} from "./server";
export { listAccounts, type AccountRow } from "./queries";
export { account, session, user, verification, type Session, type User } from "./schema";
export { AUTH_ERRORS } from "./errors";
export { emailDeliveryConfigured } from "./verification";
