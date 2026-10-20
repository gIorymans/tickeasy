"use client";

import { useTranslations } from "next-intl";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import { cn } from "@/lib/cn";
import type { Seat, SeatZone } from "@/types/booking";

interface SeatTableProps {
  zone: SeatZone;
  seats: Seat[];
  price: number;
  selectedIds: ReadonlySet<string>;
  orphanIds: ReadonlySet<string>;
  onToggleSeat: (seat: Seat) => void;
  isLocked: boolean;
}

/**
 * List mode of the seat map (DESIGN.md Accessibility): one checkbox per seat with its row, number
 * and price, so the seats can be picked with a keyboard and read by screen readers. Unavailable
 * seats stay listed but cannot be checked.
 */
export function SeatTable({ zone, seats, price, selectedIds, orphanIds, onToggleSeat, isLocked }: SeatTableProps) {
  const t = useTranslations("Booking.seats");
  const { formatPrice } = useEventFormatters();
  const ordered = [...seats].sort((a, b) => a.y - b.y || a.x - b.x);

  return (
    <div className="max-h-[28rem] overflow-y-auto rounded-sm border border-border bg-surface">
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">{t("tableCaption", { zone: zone.name })}</caption>
        <thead className="sticky top-0 bg-surface">
          <tr className="border-b border-border text-label-md text-ink-muted">
            <th scope="col" className="px-lg py-sm font-semibold">{t("column.seat")}</th>
            <th scope="col" className="px-sm py-sm font-semibold">{t("column.row")}</th>
            <th scope="col" className="px-sm py-sm text-right font-semibold">{t("column.price")}</th>
            <th scope="col" className="px-lg py-sm font-semibold">{t("column.status")}</th>
          </tr>
        </thead>
        <tbody>
          {ordered.map((seat) => {
            const isSelected = selectedIds.has(seat.id);
            const isOrphan = orphanIds.has(seat.id);
            const status = isSelected
              ? t("legend.selected")
              : !seat.isAvailable
                ? t("legend.unavailable")
                : isOrphan
                  ? t("legend.orphan")
                  : t("legend.available");
            return (
              <tr key={seat.id} className={cn("border-b border-border last:border-b-0", isSelected && "bg-neutral")}>
                <td className="px-lg py-0">
                  <label className="flex min-h-tap-min cursor-pointer items-center gap-md text-label-md text-ink has-[:disabled]:cursor-not-allowed has-[:disabled]:text-ink-muted">
                    <input
                      type="checkbox"
                      className="size-lg shrink-0 accent-ink"
                      checked={isSelected}
                      disabled={isLocked || (!seat.isAvailable && !isSelected)}
                      onChange={() => onToggleSeat(seat)}
                    />
                    <span>{t("seatName", { label: seat.label })}</span>
                  </label>
                </td>
                <td className="px-sm text-body-sm text-ink">{seat.row}</td>
                <td className="px-sm text-right text-price-md whitespace-nowrap text-ink">{formatPrice(price)}</td>
                <td className={cn("px-lg text-body-sm", isOrphan ? "text-danger" : "text-ink-muted")}>{status}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
