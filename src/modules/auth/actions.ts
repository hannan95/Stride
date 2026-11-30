"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { describeError, logger } from "@/shared/logging";
import { auth, getCurrentSession } from "./server";
import { emailDeliveryConfigured } from "./verification";

/**
 * Module / auth — actions
 * -----------------------
 * "Send me the verification link again." Called from plain <form>s in the admin
 * gate and on the account page, so it works without client JavaScript.
 *
 * The address is never taken from the form: it comes from the session, so this
 * endpoint can't be used to spray verification mail at arbitrary addresses.
 */

/** Only same-site paths are honoured, so `?redirectTo=` can't become an open redirect. */
function safePath(raw: FormDataEntryValue | null): string {
  const value = String(raw ?? "");
  return value.startsWith("/") && !value.startsWith("//") ? value : "/account";
}

export async function resendVerificationEmail(formData: FormData): Promise<void> {
  const backTo = safePath(formData.get("redirectTo"));

  const session = await getCurrentSession();
  if (!session) redirect("/account");
  if (session.user.emailVerified) redirect(`${backTo}?verify=already`);

  try {
    await auth.api.sendVerificationEmail({
      body: { email: session.user.email, callbackURL: "/account?verified=1" },
      headers: await headers(),
    });
  } catch (error) {
    logger.warn("auth.verification_request_failed", {
      userId: session.user.id,
      ...describeError(error),
    });
    redirect(`${backTo}?verify=failed`);
  }

  // Without a provider nothing was mailed: the link is in the server log, and
  // saying "sent" would send the owner looking in an inbox that stays empty.
  redirect(`${backTo}?verify=${emailDeliveryConfigured ? "sent" : "logged"}`);
}
