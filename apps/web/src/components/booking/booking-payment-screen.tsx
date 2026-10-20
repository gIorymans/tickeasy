"use client";

import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { OutcomeMessage } from "@/components/feedback/outcome-message";
import { ButtonLink } from "@/components/ui/button-link";
import { bookingDetailsPath, bookingTicketsPath } from "@/config/routes";
import { BookingShell, useBookingFlowHold } from "./booking-shell";

function BookingPaymentContent({ sessionId }: { sessionId: string }) {
  const t = useTranslations("Booking");
  const { state } = useBookingFlowHold();

  if (state.kind !== "active") {
    return (
      <OutcomeMessage
        headingLevel={1}
        title={t("details.noHoldTitle")}
        body={t("payment.noHoldBody")}
        actions={
          <ButtonLink href={bookingTicketsPath(sessionId)} className="w-full sm:w-auto">
            {t("details.noHoldAction")}
          </ButtonLink>
        }
      />
    );
  }
  return (
    <OutcomeMessage
      headingLevel={1}
      title={t("payment.title")}
      body={t("payment.body")}
      actions={
        <ButtonLink href={bookingDetailsPath(sessionId)} variant="secondary" className="w-full sm:w-auto">
          {t("payment.back")}
        </ButtonLink>
      }
    />
  );
}

/**
 * Booking step 3 "Thanh toán" placeholder until TASK 09: keeps the shared hold countdown so the
 * hand-off from step 2 and the way back can be checked.
 */
export function BookingPaymentScreen() {
  const { sessionId } = useParams<{ sessionId: string }>();
  return (
    <BookingShell sessionId={sessionId} step="payment">
      <BookingPaymentContent sessionId={sessionId} />
    </BookingShell>
  );
}
