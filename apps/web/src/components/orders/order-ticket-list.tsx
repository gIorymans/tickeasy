import { useLocale, useTranslations } from "next-intl";
import { TicketStatusTag } from "@/components/tickets/ticket-status-tag";
import { ticketDetailPath } from "@/config/routes";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { BuyerOrderDto } from "@/types/order";

/** Price snapshots are printed independently: no client recalculation of paid or discount totals. */
export function OrderTicketList({ order }: { order: BuyerOrderDto }) {
  const t = useTranslations("Orders");
  const locale = useLocale() as AppLocale;
  const { formatPrice } = useEventFormatters();
  return (
    <section
      aria-labelledby="order-tickets-heading"
      className="bg-surface p-lg md:p-xl"
    >
      <h2 id="order-tickets-heading" className="text-headline-md text-ink">
        {t("tickets")}
      </h2>
      <ul className="mt-lg divide-y divide-border">
        {order.items.map((item) => (
          <li
            key={item.id}
            className="flex flex-col gap-lg py-xl first:pt-sm last:pb-0"
          >
            <div className="flex flex-wrap items-start justify-between gap-sm">
              <div className="flex min-w-0 flex-col gap-xs">
                <h3 className="text-headline-sm break-words text-ink">
                  {item.ticket_class_name[locale]}
                </h3>
                <p className="text-body-sm text-ink-muted">
                  {t("quantity", { count: item.quantity })} ·{" "}
                  {item.seat_label
                    ? t("seat", { seat: item.seat_label })
                    : t("generalAdmission")}
                </p>
              </div>
              {item.ticket_status ? (
                <TicketStatusTag
                  status={
                    item.ticket_status === "CHECKED_IN"
                      ? "used"
                      : item.ticket_status === "VOIDED"
                        ? item.ticket_refund_status === "SUCCESS"
                          ? "refunded"
                          : "cancelled"
                        : "valid"
                  }
                />
              ) : (
                <span className="rounded-sm bg-neutral px-sm py-xs text-label-sm text-ink-muted">
                  {t(
                    item.status === "CANCELLED" ? "itemCancelled" : "notIssued",
                  )}
                </span>
              )}
            </div>
            <dl className="grid grid-cols-2 gap-x-lg gap-y-lg lg:grid-cols-4">
              <PriceField
                label={t("listPrice")}
                value={formatPrice(item.list_price)}
              />
              <PriceField
                label={t("salePrice")}
                value={formatPrice(item.sale_price)}
              />
              <PriceField
                label={t("allocatedDiscount")}
                value={formatPrice(item.discount_allocated)}
              />
              <PriceField
                label={t("paidPrice", { count: item.quantity })}
                value={formatPrice(item.paid_price)}
                strong
              />
            </dl>
            {item.ticket_id && (
              <Link
                href={ticketDetailPath(item.ticket_id)}
                className="inline-flex min-h-tap-min items-center self-start text-label-md text-ink underline underline-offset-4"
              >
                {t("viewTicket")}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function PriceField({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-label-sm text-ink-subtle">{label}</dt>
      <dd
        className={
          strong
            ? "mt-xs text-price-md text-ink tabular-nums"
            : "mt-xs text-body-sm text-ink tabular-nums"
        }
      >
        {value}
      </dd>
    </div>
  );
}
