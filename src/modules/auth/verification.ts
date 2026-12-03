import {
  drainOutbox,
  emailDeliveryConfigured,
  queuePasswordResetEmail,
  queueVerificationEmail,
} from "@/modules/email";
import { serverEnv } from "@/shared/env";
import { logger } from "@/shared/logging";

/**
 * Module / auth — auth email delivery
 * -----------------------------------
 * Better Auth mints the tokens; this file queues the two mails that carry them
 * and then drains the outbox inline, because in both cases a person is sitting
 * on the page waiting for the message.
 *
 * Queuing rather than posting straight to Resend buys two things:
 *
 *  - one transport for every email the app sends, and
 *  - a retry: if Resend is down while someone signs up, the row stays pending
 *    and the cron sweep sends it later, instead of the link being lost.
 *
 * Two properties still matter:
 *
 *  - **Never throw.** Sign-up calls this through `sendOnSignUp`; a mail outage
 *    must not turn "create an account" into an error.
 *  - **Always leave a way in.** With no `RESEND_API_KEY` the verification link
 *    is written to the server log (Vercel → Deployment → Logs), which only the
 *    deployment owner can read — the same trust boundary as the admin panel.
 *    A password reset link is deliberately **not** logged: it would let anyone
 *    who can read the logs take over an account.
 */

export { emailDeliveryConfigured };

/**
 * The origin a mailed link must use.
 *
 * Vercel exports the project's production domain on every deployment, so it is
 * the one value that cannot go stale. Locally it is absent and the configured
 * origin is used instead.
 */
function publicAppOrigin(): string | null {
  const productionHost = serverEnv.VERCEL_PROJECT_PRODUCTION_URL;
  if (productionHost) return `https://${productionHost.replace(/\/+$/, "")}`;
  return serverEnv.NEXT_PUBLIC_APP_URL ?? serverEnv.BETTER_AUTH_URL ?? null;
}

/**
 * Rewrite a generated link so it points at the public site.
 *
 * Better Auth mints both links from `baseURL` (our `BETTER_AUTH_URL`). Sign-up
 * still works when that value is stale, and the mail still arrives — but the
 * link leads to Vercel's "DEPLOYMENT_NOT_FOUND", because every deployment has
 * its own hostname and the old ones stop answering. That failure is invisible
 * to the shopper and looks like a broken shop, so the origin is replaced with
 * the canonical public one and only the path and token are kept.
 */
export function toPublicUrl(generated: string): string {
  const origin = publicAppOrigin();
  if (!origin) return generated;

  try {
    const url = new URL(generated);
    const target = new URL(origin);
    if (url.origin === target.origin) return generated;

    url.protocol = target.protocol;
    // `host` alone keeps the old port when the replacement has none, so both
    // halves are set explicitly — otherwise a localhost link turns into
    // `https://production.example:3000`, which resolves to nothing.
    url.hostname = target.hostname;
    url.port = target.port;
    return url.toString();
  } catch {
    // A malformed link is Better Auth's problem to surface, not ours to hide.
    return generated;
  }
}

export async function deliverVerificationEmail({
  to,
  url,
  token,
}: {
  to: string;
  url: string;
  token: string;
}): Promise<void> {
  if (!emailDeliveryConfigured) {
    logger.warn("auth.verification_link_undelivered", {
      reason: "RESEND_API_KEY is not set",
      hint: "Add RESEND_API_KEY (and EMAIL_FROM) to send this link by email instead.",
      to,
      url,
    });
    return;
  }

  const queued = await queueVerificationEmail({ to, url: toPublicUrl(url), token });
  if (!queued) {
    logger.info("auth.verification_link_duplicate", { to });
    return;
  }

  const drained = await drainOutbox({ limit: 5 });

  if (drained.sent === 0) {
    logger.warn("auth.verification_link_undelivered", {
      reason: "the email provider did not accept the message",
      hint: "It stays queued and the cron sweep retries it.",
      to,
      url,
    });
    return;
  }

  logger.info("auth.verification_link_sent", { to });
}

export async function deliverPasswordResetEmail({
  to,
  name,
  url,
  token,
}: {
  to: string;
  name: string;
  url: string;
  token: string;
}): Promise<void> {
  if (!emailDeliveryConfigured) {
    logger.warn("auth.password_reset_link_undelivered", {
      reason: "RESEND_API_KEY is not set, so the reset link was not sent",
      hint: "The link is not logged on purpose — configure email before offering password reset.",
      to,
    });
    return;
  }

  const queued = await queuePasswordResetEmail({ to, url: toPublicUrl(url), token, name });
  if (!queued) return;

  const drained = await drainOutbox({ limit: 5 });
  if (drained.sent === 0) {
    logger.warn("auth.password_reset_link_undelivered", {
      reason: "the email provider did not accept the message",
      hint: "It stays queued and the cron sweep retries it.",
      to,
    });
  }
}
