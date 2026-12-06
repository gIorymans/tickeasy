import { ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { orderDetailPath } from "@/config/orders";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import { Link } from "@/i18n/navigation";
import { formatDisplayCode } from "@/lib/format/display-code";
import type { AppLocale } from "@/i18n/routing";
import type { BuyerOrderListItemDto } from "@/types/order";
import { OrderStatus } from "./order-status";

/** Plain order row: event and session first, financial status and the exact server total alongside. */
export function OrderListRow({ order }: { order: BuyerOrderListItemDto }) {
  const t = useTranslations("Orders");
  const locale = useLocale() as AppLocale;
  const { formatDateTime, formatPrice } = useEventFormatters();
  const orderCode = formatDisplayCode("order", order.id);
  return (
    <li className="border-b border-border last:border-b-0">
      <article className="grid gap-lg p-lg md:grid-cols-12 md:p-xl">
        <div className="flex min-w-0 flex-col gap-sm md:col-span-8">
          <p className="font-mono text-code-md break-all text-ink-subtle">
            {orderCode}
          </p>
          <h2 className="text-headline-sm break-words text-ink">
            <Link
              href={orderDetailPath(order.id)}
              className="underline-offset-4 hover:underline"
            >
              {order.event.name?.[locale] ?? t("eventUnavailable")}
            </Link>
          </h2>
          {order.event.organizer_name && (
            <p className="text-body-sm text-ink-subtle">
              {order.event.organizer_name}
            </p>
          )}
          <p className="text-body-sm text-ink">
            {formatDateTime(order.session.starts_at)}
          </p>
          <p className="text-body-sm text-ink-subtle">
            {t("placedAt", {
              date: formatDateTime(order.created_at),
            })}
          </p>
        </div>
        <div className="flex min-w-0 flex-col items-start gap-md md:col-span-4 md:items-end">
          <OrderStatus
            status={order.status}
            refundStatus={order.refund_status}
          />
          <p className="text-price-lg text-ink tabular-nums">
            {formatPrice(order.pricing.payable_amount)}
          </p>
          <Link
            href={orderDetailPath(order.id)}
            aria-label={t("viewOrder", { id: orderCode })}
            className="inline-flex min-h-tap-min items-center gap-sm text-label-md text-ink underline underline-offset-4"
          >
            {t("viewDetail")}
            <ArrowRight aria-hidden size={20} strokeWidth={1.75} />
          </Link>
        </div>
      </article>
    </li>
  );
}
