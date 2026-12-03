import { drainOutbox } from "@/modules/email";
import { serverEnv } from "@/shared/env";
import { describeError, logger } from "@/shared/logging";

/**
 * GET /api/cron/email
 * -------------------
 * The safety net behind `after()`.
 *
 * Order mail is normally sent right after the Stripe webhook responds. If that
 * instance is recycled between the response and the send, the rows simply stay
 * pending — this sweep is what retries them, so "we accepted your payment but
 * never mailed the receipt" cannot become a permanent state.
 *
 * Vercel Cron sends `Authorization: Bearer $CRON_SECRET` when that variable is
 * set, which is why the check is this simple. Without the secret the route
 * answers 401 in production and refuses to run: an open endpoint that drains a
 * mail queue is an invitation to burn the Resend quota.
 */

export async function GET(request: Request): Promise<Response> {
  const secret = serverEnv.CRON_SECRET;

  if (secret) {
    if (request.headers.get("authorization") !== `Bearer ${secret}`) {
      return new Response("Unauthorized", { status: 401 });
    }
  } else if (serverEnv.NODE_ENV === "production") {
    logger.warn("email.cron_unconfigured", { reason: "CRON_SECRET is not set" });
    return new Response("Cron not configured", { status: 503 });
  }

  try {
    const drained = await drainOutbox({ limit: 25 });
    logger.info("email.cron_drained", { ...drained });
    return Response.json({ ok: true, ...drained });
  } catch (error) {
    logger.error("email.cron_failed", { ...describeError(error) });
    return new Response("Drain failed", { status: 500 });
  }
}
