"use client";

import { useTranslations } from "next-intl";
import { createContext, useContext, useState, type ReactNode } from "react";
import { OutcomeMessage } from "@/components/feedback/outcome-message";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { bookingFlowPrefix, bookingTicketsPath } from "@/config/routes";
import { useBookingHold, type BookingHold } from "@/hooks/use-booking-hold";
import { useBookingStoreHydrated } from "@/hooks/use-booking-store-hydrated";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import { useRouter } from "@/i18n/navigation";
import { useBookingStore } from "@/stores/booking-store";
import { BookingDialog } from "./booking-dialog";
import { BookingSkeleton } from "./booking-skeleton";
import { BookingSteps, type BookingStep } from "./booking-steps";
import { HoldTimerBar } from "./hold-timer-bar";

const BookingHoldContext = createContext<BookingHold | null>(null);

/** Hold of the current booking flow, for steps rendered inside `BookingShell`. */
export function useBookingFlowHold(): BookingHold {
  const hold = useContext(BookingHoldContext);
  if (!hold) throw new Error("useBookingFlowHold must be used inside BookingShell");
  return hold;
}

interface BookingShellProps {
  sessionId: string;
  step: BookingStep;
  children: ReactNode;
}

/**
 * Frame shared by booking steps 1 to 3: step indicator, the hold countdown under the header, the
 * leave confirmation and "Hủy giữ chỗ". When the hold runs out the page content is replaced by
 * "Hết thời gian giữ chỗ" and "Chọn lại vé" (DESIGN.md `hold-timer`). Children render only once
 * the stored flow is read back, so a reload never shows an empty selection first.
 * Once step 3 has settled (the browser is leaving for the payment provider, or the gateway ended
 * the hold while creating the order), the timer, the leave confirmation and the expiry message
 * give way to the payment page, which owns the outcome (DESIGN.md: the timer runs until the
 * hand-off to MoMo).
 */
export function BookingShell({ sessionId, step, children }: BookingShellProps) {
  const t = useTranslations("Booking");
  const router = useRouter();
  const isHydrated = useBookingStoreHydrated();
  const hold = useBookingHold(sessionId);
  const { state } = hold;
  const paymentStage = useBookingStore((store) => (step === "payment" ? store.paymentStage : null));
  const isPaymentSettled = paymentStage !== null;
  const isHolding = state.kind === "active" && !isPaymentSettled;
  // From step 2 or 3 the way back to step 1 gives the hold up, so it is confirmed first.
  const guard = useLeaveGuard(
    isHolding,
    bookingFlowPrefix(sessionId),
    step === "tickets" ? undefined : bookingTicketsPath(sessionId),
  );
  const isBackPending = guard.pendingKind === "step";
  // The hold the cancel dialog was opened for. Next.js keeps visited steps mounted but hidden
  // (cacheComponents keeps them in <Activity>), so a plain boolean outlived the hold it belonged
  // to and reopened the dialog over the next hold of the same session.
  const reservationId = state.kind === "none" ? null : state.reservation.id;
  const [cancelFor, setCancelFor] = useState<string | null>(null);
  const isCancelOpen = cancelFor !== null && cancelFor === reservationId;
  const setCancelOpen = (open: boolean) => setCancelFor(open ? reservationId : null);
  const isOver = (state.kind === "expired" || state.kind === "released") && !isPaymentSettled;
  const overKey = state.kind === "released" ? "released" : "expired";

  const chooseAgain = () => {
    hold.forget();
    if (step !== "tickets") router.push(bookingTicketsPath(sessionId));
  };

  // Cancelling gives the tickets up, so the selection goes too; "Quay lại chọn vé" below keeps it
  // on purpose, to let the buyer change the choice.
  const cancelHold = async () => {
    if (!(await hold.release())) return;
    useBookingStore.getState().clearDraft(sessionId);
    setCancelOpen(false);
    if (step !== "tickets") router.push(bookingTicketsPath(sessionId));
  };

  const backToSelection = async () => {
    if (!(await hold.release())) return;
    guard.stay();
    router.push(bookingTicketsPath(sessionId));
  };

  let content: ReactNode = children;
  if (!isHydrated) content = <BookingSkeleton />;
  else if (isOver) {
    content = (
      <OutcomeMessage
        headingLevel={1}
        title={t(`${overKey}.title`)}
        body={t(`${overKey}.body`)}
        actions={
          <Button onClick={chooseAgain} className="w-full sm:w-auto">
            {t("expired.action")}
          </Button>
        }
      />
    );
  }

  return (
    <BookingHoldContext.Provider value={hold}>
      {isHolding && <HoldTimerBar deadline={state.deadline} onCancel={() => setCancelOpen(true)} />}
      <Container className="flex flex-col gap-xl py-xl md:gap-2xl md:py-2xl">
        <BookingSteps current={step} />
        {content}
      </Container>
      {/* The timer bar announces the 5 and 1 minute marks; the end of the hold, and the step 3
          outcome that replaces the page, are read here. */}
      <p role="status" aria-live="assertive" aria-atomic="true" className="sr-only">
        {isOver ? t(`${overKey}.title`) : paymentStage ? t(`payment.${paymentStage.kind}.title`) : ""}
      </p>

      <BookingDialog
        isOpen={isCancelOpen && isHolding}
        title={t("cancelDialog.title")}
        primaryLabel={t("cancelDialog.keep")}
        onPrimary={() => setCancelOpen(false)}
        secondaryLabel={t("cancelDialog.confirm")}
        onSecondary={() => void cancelHold()}
        isSecondaryPending={hold.isReleasing}
        secondaryPendingLabel={t("cancelDialog.confirming")}
        errorMessage={hold.releaseFailed ? t("cancelDialog.failed") : null}
        onDismiss={() => setCancelOpen(false)}
      >
        <p className="text-body-md text-ink">{t("cancelDialog.body")}</p>
      </BookingDialog>

      <BookingDialog
        isOpen={isBackPending}
        title={t("backDialog.title")}
        primaryLabel={t("backDialog.keep")}
        onPrimary={guard.stay}
        secondaryLabel={t("backDialog.back")}
        onSecondary={() => void backToSelection()}
        isSecondaryPending={hold.isReleasing}
        secondaryPendingLabel={t("backDialog.backing")}
        errorMessage={hold.releaseFailed ? t("cancelDialog.failed") : null}
        onDismiss={guard.stay}
      >
        <p className="text-body-md text-ink">{t("backDialog.body")}</p>
      </BookingDialog>

      <BookingDialog
        isOpen={guard.pendingKind === "leave"}
        title={t("leaveDialog.title")}
        primaryLabel={t("leaveDialog.stay")}
        onPrimary={guard.stay}
        secondaryLabel={t("leaveDialog.leave")}
        onSecondary={guard.confirmLeave}
        onDismiss={guard.stay}
      >
        <p className="text-body-md text-ink">{t("leaveDialog.body")}</p>
      </BookingDialog>
    </BookingHoldContext.Provider>
  );
}
