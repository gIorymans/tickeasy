"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import type { SummaryLine } from "@/lib/booking/ticket-selection";

interface SelectedSeatListProps {
  /** Seat lines of the order summary. */
  lines: SummaryLine[];
  onRemove: (seatId: string) => void;
  isLocked: boolean;
}

/** Seats picked so far, across zones, each with its own "Bỏ chọn" button. */
export function SelectedSeatList({ lines, onRemove, isLocked }: SelectedSeatListProps) {
  const t = useTranslations("Booking.seats");
  const { formatPrice } = useEventFormatters();

  return (
    <div className="flex flex-col gap-sm">
      <h3 className="text-label-lg text-ink">
        {t("selectedHeading")} <span className="text-ink-subtle tabular-nums">({lines.length})</span>
      </h3>
      {lines.length === 0 ? (
        <p className="text-body-sm text-ink-muted">{t("selectedEmpty")}</p>
      ) : (
        <ul className="-mx-margin-mobile divide-y divide-border md:mx-0">
          {lines.map((line) => (
            <li key={line.key} className="flex items-center gap-md bg-surface py-xs pr-xs pl-lg">
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="text-stub-meta text-ink">{t("seatName", { label: line.seatLabel ?? "" })}</p>
                <p className="text-body-sm break-words text-ink-subtle">{line.className}</p>
              </div>
              <p className="shrink-0 text-price-md text-ink">{formatPrice(line.amount)}</p>
              <button
                type="button"
                disabled={isLocked}
                onClick={() => onRemove(line.key)}
                aria-label={t("removeSeat", { label: line.seatLabel ?? "" })}
                title={t("remove")}
                className="inline-flex size-tap-min shrink-0 items-center justify-center rounded-sm text-ink hover:bg-neutral disabled:text-border-strong"
              >
                <X aria-hidden size={20} strokeWidth={1.75} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
