"use client";

import { ChevronUp, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Dialog, Modal, ModalOverlay } from "react-aria-components";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import type { SummaryLine } from "@/lib/booking/ticket-selection";
import { HoldButton, type HoldActionState } from "./hold-action";
import { OrderSummary } from "./order-summary";

interface OrderSummaryBarProps {
  eventName: string;
  sessionStartsAt: string;
  lines: SummaryLine[];
  subtotal: number;
  totalCount: number;
  action: HoldActionState;
}

/**
 * Phones and tablets: the order summary collapsed in a 72px bar fixed above the tab bar, with the
 * subtotal and "Giữ chỗ và tiếp tục"; tapping the summary opens it in full as a bottom sheet
 * (DESIGN.md Layout, booking). `data-sticky-bar` lets the layout reserve the bar's height.
 */
export function OrderSummaryBar({ eventName, sessionStartsAt, lines, subtotal, totalCount, action }: OrderSummaryBarProps) {
  const t = useTranslations("Booking.summary");
  const { formatPrice } = useEventFormatters();
  const [isOpen, setOpen] = useState(false);
  const reasonId = "hold-reason-bar";

  return (
    <>
      <div
        data-sticky-bar
        className="fixed inset-x-0 bottom-[calc(var(--spacing-4xl)+env(safe-area-inset-bottom))] z-20 bg-surface shadow-sticky-bar md:bottom-0 md:pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <div className="mx-auto flex h-sticky-bar max-w-content-max items-center gap-md px-margin-mobile md:px-margin-desktop">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={isOpen}
            onClick={() => setOpen(true)}
            className="-ml-sm flex h-full min-w-0 flex-1 items-center gap-xs rounded-sm px-sm text-left"
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="sr-only">{t("open")}. </span>
              <span className="truncate text-price-md text-ink">{formatPrice(subtotal)}</span>
              <span id={reasonId} aria-live="polite" className="line-clamp-2 text-label-sm text-ink-muted">
                {action.blockedReason ?? t("ticketCount", { count: totalCount })}
              </span>
            </span>
            <ChevronUp aria-hidden size={20} strokeWidth={1.75} className="shrink-0 text-ink" />
          </button>
          <HoldButton action={action} describedBy={reasonId} className="shrink-0" />
        </div>
      </div>

      <ModalOverlay
        isOpen={isOpen}
        onOpenChange={setOpen}
        isDismissable
        className="fixed inset-0 z-40 bg-ink/55 data-[entering]:animate-overlay-in data-[exiting]:animate-overlay-out lg:hidden"
      >
        <Modal className="fixed inset-x-0 bottom-0 flex max-h-[85dvh] flex-col rounded-t-md bg-neutral shadow-overlay outline-none data-[entering]:animate-sheet-in data-[exiting]:animate-sheet-out">
          <Dialog aria-labelledby="order-summary-sheet-heading" className="flex min-h-0 flex-1 flex-col outline-none">
            {({ close }) => (
              <>
                <div className="flex justify-end px-xs pt-xs">
                  <button
                    type="button"
                    onClick={close}
                    aria-label={t("close")}
                    className="inline-flex size-tap-min items-center justify-center rounded-sm text-ink"
                  >
                    <X aria-hidden size={20} strokeWidth={1.75} />
                  </button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto px-lg pb-[calc(var(--spacing-lg)+env(safe-area-inset-bottom))]">
                  <OrderSummary
                    headingId="order-summary-sheet-heading"
                    eventName={eventName}
                    sessionStartsAt={sessionStartsAt}
                    lines={lines}
                    subtotal={subtotal}
                  />
                </div>
              </>
            )}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </>
  );
}
