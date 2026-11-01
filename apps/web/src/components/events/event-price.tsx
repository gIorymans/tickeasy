import { useTranslations } from "next-intl";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import type { EventSummary } from "@/types/catalog";
import { SaleStateTag } from "./sale-state-tag";

/** "Từ 350.000 ₫", or the sale state tag when the event cannot be bought. */
export function EventPrice({ event }: { event: Pick<EventSummary, "minPrice" | "saleState"> }) {
  const t = useTranslations("Events");
  const { formatPrice } = useEventFormatters();

  if (event.saleState !== "ON_SALE") return <SaleStateTag state={event.saleState} />;
  if (event.minPrice === null) return null;

  return (
    <p className="text-price-md text-ink">{t("priceFrom", { price: formatPrice(event.minPrice) })}</p>
  );
}
