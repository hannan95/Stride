import Link from "next/link";
import { noIndex } from "@/shared/seo";
import { ForgotPasswordForm } from "./forgot-password-form";

/**
 * Request a password reset link.
 *
 * The response is the same whether or not the address has an account — Better
 * Auth answers generically and so does this page. That is the whole point: the
 * form must not become a way to find out who shops here.
 */

export const metadata = { title: "Forgot password", robots: noIndex };

export default function ForgotPasswordPage() {
  return (
    <div className="mx-auto max-w-md px-5 py-16">
      <h1 className="text-3xl font-black tracking-tight">Forgot your password?</h1>
      <p className="mt-2 text-sm text-muted">
        Enter the address on the account and we&apos;ll mail a link to set a new password. The link
        works once and expires in an hour.
      </p>

      <ForgotPasswordForm />

      <p className="mt-6 text-sm">
        <Link href="/account" className="underline underline-offset-4">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
