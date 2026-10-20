"use client";

import { useTranslations } from "next-intl";
import type { ReactNode, RefObject } from "react";
import { REFUND_POLICY_SECTION_ID } from "@/components/event-detail/section-ids";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { eventDetailPath, ROUTES } from "@/config/routes";
import { Link } from "@/i18n/navigation";

interface PurchaseTermsFieldProps {
  eventSlug: string;
  isSelected: boolean;
  onChange: (selected: boolean) => void;
  errorMessage: string | null;
  isDisabled: boolean;
  /** The hidden native checkbox, focused when paying without the tick. */
  inputRef: RefObject<HTMLInputElement | null>;
}

/**
 * Required tick before paying: the purchase terms and the event's refund policy. Both open in a new
 * tab so the booking and its countdown stay on screen.
 */
export function PurchaseTermsField({
  eventSlug,
  isSelected,
  onChange,
  errorMessage,
  isDisabled,
  inputRef,
}: PurchaseTermsFieldProps) {
  const t = useTranslations("Booking.payment");
  const tRefund = useTranslations("Booking.refund");
  const link = (href: string) => {
    const renderLink = (chunks: ReactNode) => (
      <Link href={href} target="_blank" rel="noopener" className="font-semibold text-ink underline underline-offset-4">
        {chunks}
        <span className="sr-only"> {tRefund("newTab")}</span>
      </Link>
    );
    return renderLink;
  };

  return (
    <CheckboxField
      name="acceptedPurchaseTerms"
      isSelected={isSelected}
      onChange={onChange}
      errorMessage={errorMessage}
      isDisabled={isDisabled}
      inputRef={inputRef}
    >
      {t.rich("terms", {
        terms: link(ROUTES.termsOfUse),
        refund: link(`${eventDetailPath(eventSlug)}#${REFUND_POLICY_SECTION_ID}`),
      })}
    </CheckboxField>
  );
}
