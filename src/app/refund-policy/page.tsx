import Link from "next/link";
import { LegalList, LegalPage, LegalSection } from "@/shared/ui/legal";
import { site } from "@/shared/site";

/**
 * No-refund policy.
 *
 * The storefront copy promises no returns anywhere, and this page is the long
 * version of that. Keep the two in step: if a returns window is ever added,
 * this file, the PDP, the bag, checkout and the order status note all change
 * together. Nothing here should promise a right the site cannot honour.
 */

export const metadata = {
  title: "Refund policy",
  description: `${site.name} orders are final — no returns, no refunds, no exchanges.`,
  alternates: { canonical: "/refund-policy" },
};

const UPDATED = "3 December 2026";

export default function RefundPolicyPage() {
  return (
    <LegalPage
      title="No-refund policy"
      updated={UPDATED}
      intro={`All sales at ${site.name} are final. We do not accept returns, we do not offer refunds and we do not exchange sizes, so please check the sizing on the product page before you pay.`}
    >
      <LegalSection heading="All sales are final">
        <p>
          Once an order is paid it cannot be cancelled, returned or refunded. This includes orders
          placed in the wrong size, orders where you change your mind, and shoes that have been
          worn. Sizes are listed in US sizing on every product page, and the size you select is the
          size you are sent.
        </p>
      </LegalSection>

      <LegalSection heading="Nothing is charged until payment succeeds">
        <p>
          Choosing a size reserves it while you are in the bag, but no money moves until you finish
          on the payment page. If you close the payment page or the card is declined, the order is
          not charged and the reserved sizes go back on the shelf after a short while. A
          &ldquo;pending&rdquo; order on your receipt means exactly that: no payment was taken.
        </p>
      </LegalSection>

      <LegalSection heading="When something is wrong with the order">
        <p>
          The policy above is about changing your mind. If the shoes arrive damaged, if you receive
          the wrong item or size, or if the parcel never arrives, that is our mistake to fix. Email{" "}
          <a href={`mailto:${site.supportEmail}`} className="underline underline-offset-4">
            {site.supportEmail}
          </a>{" "}
          within 7 days of the delivery date with your order reference and a photo, and we will
          arrange a replacement, a store credit or a refund at our discretion.
        </p>
        <LegalList
          items={[
            "Report the problem within 7 days of delivery.",
            "Keep the shoes and the packaging until we have replied.",
            "Do not send anything back before we confirm where it should go.",
          ]}
        />
        <p>
          Claims made later than 7 days after delivery, or items that show signs of wear, cannot be
          accepted.
        </p>
      </LegalSection>

      <LegalSection heading="Failed, duplicate or disputed payments">
        <p>
          If a card is charged twice for one order, or a payment is taken for an order that never
          existed, contact us before your bank — we can see every payment attempt against an order
          and will reverse a genuine duplicate. If you open a chargeback, the order and its payment
          records are what we send to the card network in response.
        </p>
      </LegalSection>

      <LegalSection heading="A note on this store">
        <p>
          This is a demonstration shop running in Stripe test mode, so no real money changes hands
          and no shoes are shipped. The wording above is a template for a store with a final-sale
          policy — have it reviewed for the consumer-protection rules where you actually sell
          before using it for real orders.
        </p>
        <p>
          See also our{" "}
          <Link href="/privacy" className="underline underline-offset-4">
            privacy policy
          </Link>
          .
        </p>
      </LegalSection>
    </LegalPage>
  );
}
