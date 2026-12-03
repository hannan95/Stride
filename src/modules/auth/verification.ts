import {
  drainOutbox,
  emailDeliveryConfigured,
  queuePasswordResetEmail,
  queueVerificationEmail,
} from "@/modules/email";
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

  const queued = await queueVerificationEmail({ to, url, token });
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

  const queued = await queuePasswordResetEmail({ to, url, token, name });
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
