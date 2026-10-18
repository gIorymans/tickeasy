"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import { usePurchaseAction, type PurchaseDisabledReason } from "@/hooks/use-purchase-action";
import { useEventPurchase } from "./event-purchase-context";
import { SESSIONS_SECTION_ID } from "./section-ids";

/** Sentence explaining why "Chọn vé" is disabled. */
function usePurchaseReasonText() {
  const t = useTranslations("EventDetail.reason");
  const { describeDate, formatTime } = useEventFormatters();

  return (reason: PurchaseDisabledReason): string => {
    if (reason.reason === "NOT_OPEN") {
      return t("NOT_OPEN", {
        time: formatTime(reason.opensAt),
        date: describeDate(reason.opensAt).dayMonth,
      });
    }
    return t(reason.reason);
  };
}

/** Jumps to the schedule while no session is picked, so the disabled button has a way forward. */
function ChooseSessionLink({ id, className }: { id?: string; className?: string }) {
  const t = useTranslations("EventDetail");
  return (
    <a id={id} href={`#${SESSIONS_SECTION_ID}`} className={buttonVariants({ variant: "tertiary", className })}>
      {t("goToSessions")}
    </a>
  );
}

/** Hint under an enabled button: what happens next for this buyer. */
function useNextStepHint(action: ReturnType<typeof usePurchaseAction>): string | null {
  const t = useTranslations("EventDetail");
  if (action.disabledReason) return null;
  if (action.isGuest) return t("guestHint");
  if (action.isWaitingRoomEnabled) return t("waitingRoomHint");
  return null;
}

function SelectTicketsButton({
  action,
  describedBy,
  className,
}: {
  action: ReturnType<typeof usePurchaseAction>;
  describedBy: string;
  className?: string;
}) {
  const t = useTranslations("EventDetail");
  return (
    <Button
      variant="primary"
      disabled={action.disabledReason !== null || action.isNavigating}
      aria-describedby={describedBy}
      onClick={action.start}
      className={className}
    >
      {action.isNavigating ? t("navigating") : t("selectTickets")}
    </Button>
  );
}

/** Desktop purchase column (4/12, sticky): selected session, starting price and "Chọn vé". */
export function PurchasePanel() {
  const t = useTranslations("EventDetail");
  const tEvents = useTranslations("Events");
  const { fromPrice } = useEventPurchase();
  const { formatDateTime, formatPrice } = useEventFormatters();
  const action = usePurchaseAction();
  const reasonText = usePurchaseReasonText();
  const hint = useNextStepHint(action);
  const noteId = useId();

  const isEventClosed =
    action.disabledReason?.reason === "CANCELLED" || action.disabledReason?.reason === "ENDED";

  return (
    <section aria-labelledby={`${noteId}-heading`} className="flex flex-col gap-lg rounded-md bg-surface p-xl">
      <h2 id={`${noteId}-heading`} className="text-headline-sm text-ink">
        {t("purchaseHeading")}
      </h2>
      <div className="flex flex-col gap-xs">
        <p className="text-label-md text-ink-muted">{t("selectedSession")}</p>
        <p className="text-stub-meta text-ink">
          {action.selectedSession ? formatDateTime(action.selectedSession.startsAt) : t("noSessionSelected")}
        </p>
      </div>
      {!isEventClosed && (
        <p className="text-price-lg text-ink">{tEvents("priceFrom", { price: formatPrice(fromPrice) })}</p>
      )}
      <SelectTicketsButton action={action} describedBy={noteId} className="w-full" />
      {action.disabledReason?.reason === "chooseSession" ? (
        <ChooseSessionLink id={noteId} className="-mt-sm -ml-sm self-start" />
      ) : (
        <p id={noteId} aria-live="polite" className="text-body-sm text-ink-muted">
          {action.disabledReason ? reasonText(action.disabledReason) : hint}
        </p>
      )}
    </section>
  );
}

/**
 * Phone and tablet bar fixed above the tab bar (`sticky-bar`, 72px): starting price, the
 * selected session or the reason the button is disabled, and "Chọn vé" filling the rest.
 * `data-sticky-bar` lets the page reserve its height (BOTTOM_NAV_OFFSET_CLASS).
 */
export function PurchaseBar() {
  const tEvents = useTranslations("Events");
  const { fromPrice } = useEventPurchase();
  const { formatDateTime, formatPrice } = useEventFormatters();
  const action = usePurchaseAction();
  const reasonText = usePurchaseReasonText();
  const hint = useNextStepHint(action);
  const noteId = useId();

  const isEventClosed =
    action.disabledReason?.reason === "CANCELLED" || action.disabledReason?.reason === "ENDED";
  const note = action.disabledReason
    ? reasonText(action.disabledReason)
    : (hint ?? (action.selectedSession && formatDateTime(action.selectedSession.startsAt)));

  return (
    <div
      data-sticky-bar
      className="fixed inset-x-0 bottom-[calc(var(--spacing-4xl)+env(safe-area-inset-bottom))] z-20 bg-surface shadow-sticky-bar md:bottom-0 md:pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div className="mx-auto flex h-sticky-bar max-w-content-max items-center gap-md px-margin-mobile md:px-margin-desktop">
        <div className="flex min-w-0 max-w-1/2 flex-col">
          {!isEventClosed && (
            <p className="truncate text-price-md text-ink">
              {tEvents("priceFrom", { price: formatPrice(fromPrice) })}
            </p>
          )}
          {action.disabledReason?.reason === "chooseSession" ? (
            // The 72px bar has no room for the sentence and a link, so the link is the note.
            <ChooseSessionLink id={noteId} className="-ml-sm self-start" />
          ) : (
            <p id={noteId} aria-live="polite" className="line-clamp-2 text-label-sm text-ink-muted">
              {note}
            </p>
          )}
        </div>
        <SelectTicketsButton action={action} describedBy={noteId} className="min-w-0 flex-1" />
      </div>
    </div>
  );
}
