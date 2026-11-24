import { Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { ButtonLink } from "@/components/ui/button-link";
import { bookingDetailsPath } from "@/config/routes";
import type { Recipient } from "@/types/checkout";

const HEADING_ID = "recipient-review-heading";

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-xs sm:flex-row sm:items-baseline sm:gap-lg">
      <dt className="text-body-sm text-ink-subtle sm:w-[140px] sm:shrink-0">{label}</dt>
      <dd className="min-w-0 text-body-md break-words text-ink">{value}</dd>
    </div>
  );
}

interface RecipientReviewProps {
  /** Recipient saved on the hold by step 2; null when step 2 was skipped. */
  recipient: Recipient | null;
  sessionId: string;
}

/**
 * Step 3 "Người nhận vé": the recipient saved in step 2, read only, with "Sửa" back to step 2. The
 * CCCD number only shows when the event asked for it.
 */
export function RecipientReview({ recipient, sessionId }: RecipientReviewProps) {
  const t = useTranslations("Booking.payment");
  const tRecipient = useTranslations("Booking.recipient");
  const editHref = bookingDetailsPath(sessionId);

  return (
    <section aria-labelledby={HEADING_ID} className="flex flex-col gap-md">
      <div className="flex items-center justify-between gap-md">
        <h2 id={HEADING_ID} className="text-headline-sm text-ink">
          {t("recipientHeading")}
        </h2>
        {recipient && (
          <ButtonLink
            href={editHref}
            variant="tertiary"
            className="-mr-sm shrink-0 no-underline hover:bg-border"
            aria-label={t("editRecipient")}
            title={t("edit")}
          >
            <Pencil size={16} aria-hidden />
          </ButtonLink>
        )}
      </div>
      <div className="-mx-margin-mobile bg-surface p-lg md:mx-0">
        {recipient ? (
          <dl className="flex flex-col gap-md">
            {recipient.fullName && <ReviewRow label={tRecipient("fullName")} value={recipient.fullName} />}
            <ReviewRow label={tRecipient("email")} value={recipient.email} />
            <ReviewRow label={tRecipient("phone")} value={recipient.phone} />
            {recipient.idCardNumber && <ReviewRow label={tRecipient("idCard")} value={recipient.idCardNumber} />}
          </dl>
        ) : (
          <div className="flex flex-col items-start gap-sm">
            <p className="text-body-md text-ink">{t("recipientMissing")}</p>
            <ButtonLink href={editHref} variant="secondary">
              {t("enterRecipient")}
            </ButtonLink>
          </div>
        )}
      </div>
    </section>
  );
}
