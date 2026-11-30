import { serverEnv } from "@/shared/env";
import { describeError, logger } from "@/shared/logging";

/**
 * Module / auth — verification link delivery
 * ------------------------------------------
 * Better Auth mints the token; this file only carries the link to the person
 * who claims the address.
 *
 * Two properties matter more than the transport:
 *
 *  - **Never throw.** Sign-up calls this through `sendOnSignUp`, so a mail
 *    outage or an unconfigured key must not turn "create an account" into an
 *    error. Failure is logged instead.
 *  - **Always leave a way in.** With no `RESEND_API_KEY` the link is written to
 *    the server log (Vercel → Deployment → Logs), which only the deployment
 *    owner can read. That is the same trust boundary as the admin panel itself,
 *    so nothing is lost: the address owner can still verify, and nobody else
 *    can.
 */

const RESEND_ENDPOINT = "https://api.resend.com/emails";

/**
 * Whether this deployment can actually mail a link.
 *
 * The UI reads this so "Send verification link" never claims a message was
 * delivered when no provider is configured and the link only reached the log.
 */
export const emailDeliveryConfigured = serverEnv.RESEND_API_KEY !== undefined;

/** `onboarding@resend.dev` is Resend's sandbox sender — fine until a domain is verified. */
const DEFAULT_FROM = "STRIDE <onboarding@resend.dev>";

function textBody(url: string): string {
  return [
    "Confirm this email address for STRIDE.",
    "",
    url,
    "",
    "The link expires in 24 hours. If you didn't ask for it, ignore this email.",
  ].join("\n");
}

function htmlBody(url: string): string {
  return [
    '<div style="font-family:system-ui,sans-serif;line-height:1.6">',
    "<p>Confirm this email address for <strong>STRIDE</strong>.</p>",
    `<p><a href="${url}" style="display:inline-block;background:#111;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:700">Verify my email</a></p>`,
    '<p style="color:#666;font-size:13px">The link expires in 24 hours. If you didn\'t ask for it, ignore this email.</p>',
    "</div>",
  ].join("");
}

export async function deliverVerificationEmail({
  to,
  url,
}: {
  to: string;
  url: string;
}): Promise<void> {
  const apiKey = serverEnv.RESEND_API_KEY;

  if (!apiKey) {
    logger.warn("auth.verification_link_undelivered", {
      reason: "RESEND_API_KEY is not set",
      hint: "Add RESEND_API_KEY (and EMAIL_FROM) to send this link by email instead.",
      to,
      url,
    });
    return;
  }

  try {
    const response = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: serverEnv.EMAIL_FROM ?? DEFAULT_FROM,
        to: [to],
        subject: "Verify your STRIDE email",
        text: textBody(url),
        html: htmlBody(url),
      }),
    });

    if (!response.ok) {
      throw new Error(`Email provider responded ${response.status}`);
    }

    logger.info("auth.verification_link_sent", { to });
  } catch (error) {
    logger.error("auth.verification_link_failed", { to, url, ...describeError(error) });
  }
}
