import { useTranslations } from "next-intl";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import type { TicketClassOffer } from "@/lib/events/event-detail-state";
import { DetailSection } from "./detail-section";

function TicketClassRow({ offer }: { offer: TicketClassOffer }) {
  const t = useTranslations("EventDetail");
  const { describeDate, formatPrice, formatPercent } = useEventFormatters();
  const { ticketClass, currentPrice, activeEarlyBird } = offer;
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
    <li className="flex items-start justify-between gap-lg bg-surface p-lg">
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
    </li>
  );
}

interface TicketClassListProps {
  offers: TicketClassOffer[];
  maxTicketsPerAccount: number;
}

/** Ticket classes with zones and the price that applies now, plus the account limit. */
export function TicketClassList({ offers, maxTicketsPerAccount }: TicketClassListProps) {
  const t = useTranslations("EventDetail");

  return (
    <DetailSection id="event-ticket-classes" title={t("ticketClassesHeading")}>
      {offers.length === 0 ? (
        <p className="text-body-md text-ink-muted">{t("noTicketClasses")}</p>
      ) : (
        <ul className="-mx-margin-mobile divide-y divide-border md:mx-0">
          {offers.map((offer) => (
            <TicketClassRow key={offer.ticketClass.id} offer={offer} />
          ))}
        </ul>
      )}
      {/* Decides how many tickets to buy, so it stays visible rather than in an accordion. */}
      <p className="text-body-sm text-ink-muted">{t("accountLimit", { count: maxTicketsPerAccount })}</p>
    </DetailSection>
  );
}
