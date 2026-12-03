import Link from "next/link";
import { Suspense } from "react";
import { noIndex } from "@/shared/seo";
import { ResetPasswordForm } from "./reset-password-form";

/**
 * Set a new password.
 *
 * Better Auth's emailed link hits `/api/auth/reset-password/<token>`, which
 * validates the token and redirects here with `?token=…`. The token is passed
 * to the form and handed back when the password is saved — it is the only thing
 * that proves the person holds the inbox.
 */

export const metadata = { title: "Reset password", robots: noIndex };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function ResetPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto max-w-md px-5 py-16">
      <h1 className="text-3xl font-black tracking-tight">Choose a new password</h1>

      <Suspense fallback={<p className="mt-4 text-sm text-muted">Checking your link…</p>}>
        <ResetPasswordContents searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ResetPasswordContents({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : null;

  if (!token) {
    return (
      <div className="mt-6">
        <p className="text-sm text-muted">
          This page needs the link from your email. Open the newest reset email and follow it here.
        </p>
        <p className="mt-4 text-sm">
          <Link href="/forgot-password" className="underline underline-offset-4">
            Send a new link
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="mt-6">
      <p className="text-sm text-muted">
        At least 8 characters. Signing in everywhere else stays signed in — your password is the
        only thing that changes.
      </p>
      <ResetPasswordForm token={token} />
      <p className="mt-6 text-sm">
        <Link href="/account" className="underline underline-offset-4">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
