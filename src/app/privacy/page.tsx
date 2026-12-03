import Link from "next/link";
import { LegalList, LegalPage, LegalSection } from "@/shared/ui/legal";
import { site } from "@/shared/site";

/**
 * Privacy policy.
 *
 * Written against what this codebase actually does — the tables in
 * modules/auth and modules/orders, the `stride_cart_id` cookie, Stripe, and the
 * providers named in .env.example — rather than boilerplate that promises
 * things the store doesn't do. Update it when one of those changes (a new
 * analytics script, a new provider, a new field on checkout).
 */

export const metadata = {
  title: "Privacy policy",
  description: `How ${site.name} collects, uses and stores your personal information.`,
  alternates: { canonical: "/privacy" },
};

const UPDATED = "3 December 2026";

export default function PrivacyPolicyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      updated={UPDATED}
      intro={`This policy explains what ${site.name} collects when you browse or order, why we collect it, and who else sees it. It covers this website only. We keep it short on purpose — if something here is unclear, ask before you order.`}
    >
      <LegalSection heading="What you give us">
        <p>At checkout we ask for:</p>
        <LegalList
          items={[
            "Your email address — for the receipt and order updates.",
            "Your name and shipping address, so the order can be delivered.",
            "The shoes, sizes and quantities in your bag, which become the order record.",
          ]}
        />
        <p>
          If you create an account we also store your name, email address and a hashed version of
          your password. We never store the password itself.
        </p>
      </LegalSection>

      <LegalSection heading="Payment details">
        <p>
          Card numbers never reach this site. Payment is handled on Stripe&apos;s own pages, and we
          receive back only an identifier for the payment, the amount, the currency and whether it
          succeeded. That is enough to mark an order paid and to refund it if we ever need to.
        </p>
      </LegalSection>

      <LegalSection heading="What the site stores on your device">
        <LegalList
          items={[
            <>
              <span className="font-semibold text-ink">Cart cookie</span> (
              <code className="font-mono text-xs">stride_cart_id</code>) — a random id that keeps
              your bag together, including as a guest. It lasts 30 days and is not used for
              advertising.
            </>,
            <>
              <span className="font-semibold text-ink">Session cookie</span> — set when you sign in,
              so the site knows it is you. It is http-only and lasts until you sign out or it
              expires.
            </>,
          ]}
        />
        <p>
          No advertising or cross-site tracking cookies are set, and no third-party analytics
          script runs on this store.
        </p>
      </LegalSection>

      <LegalSection heading="Who else sees your data">
        <p>We share the minimum each provider needs to do its job:</p>
        <LegalList
          items={[
            "Stripe — processes the payment and holds the card details.",
            "Our hosting provider — serves the site and keeps short-lived request logs.",
            "Our database provider — stores accounts and orders.",
            "Our email provider — delivers verification and order emails, once email is switched on.",
          ]}
        />
        <p>
          We do not sell your personal information, and we do not share it for anyone else&apos;s
          marketing.
        </p>
      </LegalSection>

      <LegalSection heading="How long we keep it">
        <p>
          Order records are kept for as long as we need them for accounting, tax and dispute
          handling. Your bag cookie expires after 30 days. If you ask us to delete your account we
          remove your profile; order records that we are required to keep for tax purposes stay,
          with the account link removed where we can.
        </p>
      </LegalSection>

      <LegalSection heading="Your choices">
        <LegalList
          items={[
            "Ask for a copy of what we hold about you.",
            "Ask us to correct your name, address or email.",
            "Ask us to delete your account and the data we are not required to keep.",
          ]}
        />
        <p>
          Email{" "}
          <a href={`mailto:${site.supportEmail}`} className="underline underline-offset-4">
            {site.supportEmail}
          </a>{" "}
          from the address on the account, or quote your order reference. We answer within 30 days.
        </p>
      </LegalSection>

      <LegalSection heading="Security">
        <p>
          Traffic is encrypted in transit, passwords are hashed, and payment data is never stored
          here. No system is perfect, so if you believe an account has been compromised, tell us and
          change your password.
        </p>
      </LegalSection>

      <LegalSection heading="Children">
        <p>
          The store is meant for adults. We do not knowingly collect information from anyone under
          13, and we will delete it if we learn we have.
        </p>
      </LegalSection>

      <LegalSection heading="Changes to this policy">
        <p>
          If we change how we handle data we will update this page and its date. Material changes
          that affect existing orders will also be mentioned in the email that goes with them.
        </p>
      </LegalSection>

      <LegalSection heading="A note on this store">
        <p>
          This is a demonstration shop: it runs on Stripe test mode and no real payment is taken.
          The policy above still describes exactly what the code stores, which is what you would
          need to review before using it for a real business.
        </p>
        <p>
          See also our{" "}
          <Link href="/refund-policy" className="underline underline-offset-4">
            refund policy
          </Link>
          .
        </p>
      </LegalSection>
    </LegalPage>
  );
}
