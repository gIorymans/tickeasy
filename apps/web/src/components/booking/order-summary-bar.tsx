"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Dialog, Modal, ModalOverlay } from "react-aria-components";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import type { SummaryLine } from "@/lib/booking/ticket-selection";
import { HoldButton, type HoldActionState } from "./hold-action";
import { OrderSummary, SubtotalStub } from "./order-summary";
import { BarSummaryButton, StickyBottomBar } from "./sticky-bottom-bar";

interface OrderSummaryBarProps {
  eventName: string;
  sessionStartsAt: string;
  lines: SummaryLine[];
  subtotal: number;
  totalCount: number;
  action: HoldActionState;
}

/**
 * Step 1 on phones and tablets: the order summary collapsed in the sticky bar, with the subtotal
 * and "Giữ chỗ và tiếp tục"; tapping the summary opens it in full as a bottom sheet.
 */
export function OrderSummaryBar({ eventName, sessionStartsAt, lines, subtotal, totalCount, action }: OrderSummaryBarProps) {
  const t = useTranslations("Booking.summary");
  const { formatPrice } = useEventFormatters();
  const [isOpen, setOpen] = useState(false);
  const reasonId = "hold-reason-bar";

  return (
    <>
      <StickyBottomBar>
        <BarSummaryButton
          amount={formatPrice(subtotal)}
          caption={action.blockedReason ?? t("ticketCount", { count: totalCount })}
          captionId={reasonId}
          srLabel={t("open")}
          direction="up"
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          onClick={() => setOpen(true)}
        />
        <HoldButton action={action} describedBy={reasonId} className="shrink-0" />
      </StickyBottomBar>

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
                  >
                    <SubtotalStub subtotal={subtotal} />
                  </OrderSummary>
                </div>
              </>
            )}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </>
  );
}
