import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/modules/auth";

/**
 * The one route Better Auth needs: sign-up, sign-in, sign-out, session refresh
 * and (later) OAuth callbacks all flow through here.
 *
 * This is a route handler sitting in `app/`, not inside the auth module, because
 * it is wiring: the module exposes `auth`, the app mounts it.
 */
export const { GET, POST } = toNextJsHandler(auth);
