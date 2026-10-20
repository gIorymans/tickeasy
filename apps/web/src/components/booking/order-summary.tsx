"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { StubPerforation } from "@/components/ui/stub-perforation";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import type { SummaryLine } from "@/lib/booking/ticket-selection";
import { cn } from "@/lib/cn";

interface OrderSummaryProps {
  eventName: string;
  sessionStartsAt: string;
  lines: SummaryLine[];
  /** Heading id, so a dialog can use the summary heading as its title. */
  headingId: string;
  /** Stub content below the perforation: totals, voucher, the step's action. */
  children: ReactNode;
  className?: string;
}

/**
 * `order-stub` with the ticket stub shape. Body: event, session, the chosen tickets (class, seat,
 * price). Stub: the totals of the step, never a fee line. On the neutral page background so the
 * notches read as cut-outs.
 */
export function OrderSummary({ eventName, sessionStartsAt, lines, headingId, children, className }: OrderSummaryProps) {
  const t = useTranslations("Booking.summary");
  const { formatDateTime, formatPrice } = useEventFormatters();

  return (
    <section aria-labelledby={headingId} className={cn("rounded-md bg-surface", className)}>
      <div className="flex flex-col gap-lg p-[20px]">
        <div className="flex flex-col gap-xs">
          <h2 id={headingId} className="text-headline-sm text-ink">
            {t("heading")}
          </h2>
          <p className="text-label-md break-words text-ink">{eventName}</p>
          <p className="text-body-sm text-ink-subtle">{formatDateTime(sessionStartsAt)}</p>
        </div>
        {lines.length === 0 ? (
          <p className="text-body-sm text-ink-muted">{t("empty")}</p>
        ) : (
          <ul className="flex flex-col gap-md">
            {lines.map((line) => (
              <li key={line.key} className="flex items-start justify-between gap-md">
                <div className="flex min-w-0 flex-col">
                  <p className="text-label-md break-words text-ink">{line.className}</p>
                  <p className="text-body-sm text-ink-subtle tabular-nums">
                    {line.seatLabel
                      ? t("seat", { label: line.seatLabel })
                      : t("quantity", { quantity: line.quantity, price: formatPrice(line.unitPrice) })}
                  </p>
                </div>
                <p className="shrink-0 text-price-md text-ink">{formatPrice(line.amount)}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
      <StubPerforation />
      <div className="flex flex-col gap-lg p-[20px]">{children}</div>
    </section>
  );
}

/**
 * Step 1 stub: the display-only subtotal; group discounts, vouchers and the payable total come
 * from the gateway in step 2.
 */
export function SubtotalStub({ subtotal, footer }: { subtotal: number; footer?: ReactNode }) {
  const t = useTranslations("Booking.summary");
  const { formatPrice } = useEventFormatters();

  return (
    <>
      <div className="flex flex-col gap-xs">
        <div className="flex items-baseline justify-between gap-md">
          <p className="text-label-lg text-ink">{t("subtotal")}</p>
          <p className="text-price-lg text-ink">{formatPrice(subtotal)}</p>
        </div>
        <p className="text-body-sm text-ink-subtle">{t("totalNote")}</p>
      </div>
      {footer}
    </>
  );
}
