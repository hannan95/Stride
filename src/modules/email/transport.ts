import { serverEnv } from "@/shared/env";
import { describeError, logger } from "@/shared/logging";

/**
 * Module / email — transport
 * --------------------------
 * One place that talks to Resend. It **never throws**: callers are a webhook
 * that must answer Stripe, a sign-up request, and a cron sweep, and none of
 * them should become a 500 because a third party is down. The returned error
 * string is stored on the outbox row so a failure can be read later.
 */

const RESEND_ENDPOINT = "https://api.resend.com/emails";

/**
 * `onboarding@resend.dev` is Resend's sandbox sender: it only delivers to the
 * address that owns the account. A real sender needs a verified domain —
 * `*.vercel.app` cannot be verified, so `EMAIL_FROM` is what unlocks customers.
 */
const DEFAULT_FROM = "STRIDE <onboarding@resend.dev>";

const scope = logger.child("email");

export const emailDeliveryConfigured = serverEnv.RESEND_API_KEY !== undefined;

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export type SendResult = { ok: true; providerId: string | null } | { ok: false; error: string };

export async function sendEmail(payload: EmailPayload): Promise<SendResult> {
  const apiKey = serverEnv.RESEND_API_KEY;

  if (!apiKey) {
    return { ok: false, error: "RESEND_API_KEY is not set" };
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
        to: [payload.to],
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
      }),
      // A hung request would otherwise pin a serverless invocation to its
      // timeout and leave the row stuck in `sending`.
      signal: AbortSignal.timeout(10_000),
    });

    const body = (await response.json().catch(() => null)) as
      | { id?: string; message?: string; name?: string }
      | null;

    if (!response.ok) {
      const detail = body?.message ?? body?.name ?? `Resend responded ${response.status}`;
      return { ok: false, error: detail };
    }

    return { ok: true, providerId: body?.id ?? null };
  } catch (error) {
    const described = describeError(error);
    scope.warn("send_failed", { to: payload.to, ...described });
    return {
      ok: false,
      error: typeof described?.errorMessage === "string" ? described.errorMessage : "unknown error",
    };
  }
}
