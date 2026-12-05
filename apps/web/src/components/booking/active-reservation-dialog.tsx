"use client";

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { bookingDetailsPath } from "@/config/routes";
import { toLocalDeadline, useIsPast, useSecondsLeft } from "@/hooks/use-deadline";
import { QUERY_KEYS } from "@/hooks/query-keys";
import { useRouter } from "@/i18n/navigation";
import { formatCountdown } from "@/lib/booking/countdown";
import { releaseReservation } from "@/services/booking-service";
import { useBookingStore } from "@/stores/booking-store";
import type { SessionBooking } from "@/types/booking";
import { BookingDialog } from "./booking-dialog";

/**
 * Suggested in TASKS 07: the account already holds tickets for this event (this tab after Back,
 * another tab or device). The buyer resumes that hold in step 2, or releases it to choose again.
 * The choice is required; the dialog closes by itself if the hold runs out meanwhile.
 */
export function ActiveReservationDialog({ booking }: { booking: SessionBooking }) {
  const t = useTranslations("Booking.activeDialog");
  const apiMessage = useApiErrorMessage();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isContinuing, setContinuing] = useState(false);
  const active = booking.activeReservation;
  const stored = useBookingStore((state) => state.reservation);
  // This tab's own hold keeps its clock offset, so the dialog and the timer bar show the same time.
  const offset = stored && stored.id === active?.id ? stored.clockOffsetMs : booking.clockOffsetMs;
  const deadline = active ? toLocalDeadline(active.expiresAt, offset) : null;
  const isPast = useIsPast(deadline);
  const secondsLeft = useSecondsLeft(deadline) ?? 0;

  const release = useMutation({
    mutationFn: (reservationId: string) => releaseReservation(reservationId),
    onSuccess: (_, reservationId) => {
      const store = useBookingStore.getState();
      if (store.reservation?.id === reservationId) store.setReservation(null);
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.booking });
    },
  });

  // With cacheComponents step 1 stays mounted (hidden) after "Tiếp tục phiên cũ"; ask again when
  // the buyer comes back to it.
  const { reset: resetRelease } = release;
  useEffect(() => () => {
    setContinuing(false);
    resetRelease();
  }, [resetRelease]);

  if (!active) return null;

  const resume = () => {
    useBookingStore.getState().setReservation({
      id: active.id,
      sessionId: active.sessionId,
      eventId: booking.event.id,
      expiresAt: active.expiresAt,
      clockOffsetMs: booking.clockOffsetMs,
    });
    setContinuing(true);
    router.push(bookingDetailsPath(active.sessionId));
  };

  const time = formatCountdown(secondsLeft);
  return (
    <BookingDialog
      isOpen={!isPast && !isContinuing && !release.isSuccess}
      title={t("title")}
      primaryLabel={t("continue")}
      onPrimary={resume}
      secondaryLabel={t("cancel")}
      onSecondary={() => release.mutate(active.id)}
      isSecondaryPending={release.isPending}
      secondaryPendingLabel={t("cancelling")}
      errorMessage={release.isError ? (apiMessage(release.error) ?? t("failed")) : null}
    >
      <p className="text-body-md text-ink">
        {active.sessionId === booking.session.id
          ? t("bodySameSession", { time })
          : t("bodyOtherSession", { time })}
      </p>
    </BookingDialog>
  );
}
