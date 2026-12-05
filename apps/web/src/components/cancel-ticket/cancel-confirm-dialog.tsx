"use client";

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { useTranslations } from "next-intl";
import { BookingDialog } from "@/components/booking/booking-dialog";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import type { CancelAction } from "@/hooks/use-cancel-ticket";

interface CancelConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  ticketCount: number;
  refundAmount: number;
  action: CancelAction;
}

/**
 * Last step before the request: the tickets stop working at once and cannot be restored. "Giữ vé"
 * is the yellow, focused choice; "Hủy vé" reads "Đang gửi yêu cầu..." and both buttons lock while
 * the request runs. A failure stays in the dialog so the buyer can send again with the same key.
 */
export function CancelConfirmDialog({ isOpen, onClose, ticketCount, refundAmount, action }: CancelConfirmDialogProps) {
  const t = useTranslations("CancelTicket.dialog");
  const apiMessage = useApiErrorMessage();
  const { formatPrice } = useEventFormatters();

  return (
    <BookingDialog
      isOpen={isOpen}
      title={t("title", { count: ticketCount })}
      primaryLabel={t("keep")}
      onPrimary={onClose}
      secondaryLabel={t("confirm")}
      onSecondary={action.submit}
      isSecondaryPending={action.isSubmitting}
      secondaryPendingLabel={t("confirming")}
      errorMessage={
        action.failure
          ? ((action.failure === "unknown" ? apiMessage(action.failureCause) : null) ?? t(action.failure))
          : null
      }
      onDismiss={onClose}
    >
      <p className="text-body-md text-ink">{t("effect")}</p>
      <p className="text-body-md text-ink">{t("refund", { amount: formatPrice(refundAmount) })}</p>
    </BookingDialog>
  );
}
