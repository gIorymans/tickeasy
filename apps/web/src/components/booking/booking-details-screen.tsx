"use client";

import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { OutcomeMessage } from "@/components/feedback/outcome-message";
import { ButtonLink } from "@/components/ui/button-link";
import { bookingTicketsPath } from "@/config/routes";
import { BookingShell, useBookingFlowHold } from "./booking-shell";

function BookingDetailsContent({ sessionId }: { sessionId: string }) {
  const t = useTranslations("Booking.details");
  const { state } = useBookingFlowHold();

  if (state.kind === "none") {
    return (
      <OutcomeMessage
        headingLevel={1}
        title={t("noHoldTitle")}
        body={t("noHoldBody")}
        actions={
          <ButtonLink href={bookingTicketsPath(sessionId)} className="w-full sm:w-auto">
            {t("noHoldAction")}
          </ButtonLink>
        }
      />
    );
  }
  return (
    <OutcomeMessage
      headingLevel={1}
      title={t("title")}
      body={t("body")}
      actions={
        <ButtonLink href={bookingTicketsPath(sessionId)} variant="secondary" className="w-full sm:w-auto">
          {t("back")}
        </ButtonLink>
      }
    />
  );
}

/**
 * Booking step 2 "Thông tin" placeholder until TASK 08: shows the shared hold countdown so the
 * hold, its expiry, "Hủy giữ chỗ" and a reload can be checked across steps.
 */
export function BookingDetailsScreen() {
  const { sessionId } = useParams<{ sessionId: string }>();
  return (
    <BookingShell sessionId={sessionId} step="details">
      <BookingDetailsContent sessionId={sessionId} />
    </BookingShell>
  );
}
