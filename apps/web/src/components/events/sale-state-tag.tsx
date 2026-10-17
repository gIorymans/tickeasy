import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import type { EventSaleState } from "@/types/catalog";

type InactiveSaleState = Exclude<EventSaleState, "ON_SALE">;

// Cancelled uses the danger pair, paused the warning pair (DESIGN.md Colors);
// sold out is a neutral fact, so it uses the `status-tag-used` neutral pair.
const TAG_CLASS: Record<InactiveSaleState, string> = {
  CANCELLED: "bg-danger-surface text-danger",
  SALE_PAUSED: "bg-warning-surface text-warning",
  SOLD_OUT: "bg-neutral text-ink-muted",
};

/** Text status tag shown instead of the price when the event cannot be bought. */
export function SaleStateTag({ state }: { state: InactiveSaleState }) {
  const t = useTranslations("Events");

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-sm px-[6px] py-xs text-label-sm",
        TAG_CLASS[state],
      )}
    >
      {t(`saleState.${state}`)}
    </span>
  );
}
