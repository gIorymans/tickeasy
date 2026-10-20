import { useTranslations } from "next-intl";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import type { TicketClassOffer } from "@/lib/events/event-detail-state";

/**
 * Name, zones, early-bird conditions and group discount of a ticket class (`ticket-class-row`),
 * shared by the event page and booking step 1 so both describe the class the same way.
 */
export function TicketClassInfo({ offer }: { offer: TicketClassOffer }) {
  const t = useTranslations("EventDetail");
  const { describeDate, formatPrice, formatPercent } = useEventFormatters();
  const { ticketClass, activeEarlyBird } = offer;
  const discount = ticketClass.groupDiscount;

  const earlyBirdConditions = activeEarlyBird
    ? [
        activeEarlyBird.endsAt &&
          t("earlyBirdUntil", { date: describeDate(activeEarlyBird.endsAt).dayMonth }),
        activeEarlyBird.remainingQuantity !== null &&
          t("earlyBirdRemaining", { count: activeEarlyBird.remainingQuantity }),
      ].filter((text): text is string => Boolean(text))
    : [];

  return (
    <div className="flex min-w-0 flex-col gap-xs">
      <p className="text-label-lg break-words text-ink">{ticketClass.name}</p>
      {ticketClass.zoneNames.length > 0 && (
        <p className="text-body-sm break-words text-ink-subtle">
          {t("zones", { zones: ticketClass.zoneNames.join(", ") })}
        </p>
      )}
      {earlyBirdConditions.map((condition) => (
        <p key={condition} className="text-body-sm text-ink-muted">
          {condition}
        </p>
      ))}
      {discount && (
        <p className="text-body-sm text-ink-muted">
          {discount.type === "PERCENTAGE"
            ? t("groupDiscountPercent", { count: discount.minQuantity, percent: formatPercent(discount.value) })
            : t("groupDiscountAmount", { count: discount.minQuantity, amount: formatPrice(discount.value) })}
        </p>
      )}
    </div>
  );
}

/** Price that applies now (`price-md`), with the struck-through list price during early bird. */
export function TicketClassPrice({ offer }: { offer: TicketClassOffer }) {
  const t = useTranslations("EventDetail");
  const { formatPrice } = useEventFormatters();
  const { ticketClass, currentPrice, activeEarlyBird } = offer;

  return (
    <div className="flex shrink-0 flex-col items-end gap-xs text-right">
      <p className="text-price-md text-ink">
        {activeEarlyBird && <span className="sr-only">{t("earlyBirdPrice")} </span>}
        {formatPrice(currentPrice)}
      </p>
      {activeEarlyBird && (
        <p className="text-body-sm text-ink-subtle">
          <span className="sr-only">{t("originalPrice")} </span>
          <s>{formatPrice(ticketClass.listPrice)}</s>
        </p>
      )}
    </div>
  );
}
