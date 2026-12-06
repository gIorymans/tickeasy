"use client";

import { ChevronLeft } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { Container } from "@/components/layout/container";
import { buttonVariants } from "@/components/ui/button-variants";
import { ROUTES } from "@/config/routes";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import { useBuyerOrder } from "@/hooks/use-orders";
import { Link } from "@/i18n/navigation";
import { formatDisplayCode } from "@/lib/format/display-code";
import type { AppLocale } from "@/i18n/routing";
import { OrderCode } from "./order-code";
import { OrderError } from "./order-error";
import { OrderPaymentSummary } from "./order-payment-summary";
import { OrderRecipient } from "./order-recipient";
import { OrderRefunds } from "./order-refunds";
import { OrderStatus } from "./order-status";
import { OrderTicketList } from "./order-ticket-list";
import { OrdersSkeleton } from "./orders-skeleton";
import { ResendTicketEmail } from "./resend-ticket-email";

/** Buyer order detail: immutable price/recipient snapshots with live payment and refund states. */
export function OrderDetailScreen() {
  const t = useTranslations("Orders");
  const locale = useLocale() as AppLocale;
  const { orderId } = useParams<{ orderId: string }>();
  const { query, order, canContinuePayment, isPaymentOpen, isPaymentStillValid } =
    useBuyerOrder(orderId);
  const { formatDateTime } = useEventFormatters();
  return (
    <Container className="flex flex-col gap-xl py-lg md:py-2xl">
      <Link
        href={ROUTES.orders}
        className="inline-flex min-h-tap-min items-center gap-xs self-start text-label-md text-ink underline-offset-4 hover:underline"
      >
        <ChevronLeft aria-hidden size={20} strokeWidth={1.75} />
        {t("back")}
      </Link>
      <h1 className="text-headline-lg text-ink">{t("detailHeading")}</h1>
      {query.isPending ? (
        <OrdersSkeleton />
      ) : query.isError ? (
        <OrderError error={query.error} retry={() => void query.refetch()} />
      ) : (
        order && (
          <>
            <section
              aria-labelledby="order-event-heading"
              className="flex flex-col gap-lg bg-surface p-lg md:p-xl"
            >
              <div>
                <p className="mb-xs text-label-sm text-ink-subtle">
                  {t("orderCode")}
                </p>
                <OrderCode code={order.id} />
              </div>
              <OrderStatus
                status={order.status}
                refundStatus={order.refund_status}
              />
              <div className="flex flex-col gap-sm">
                <h2
                  id="order-event-heading"
                  className="text-headline-md break-words text-ink"
                >
                  {order.event.name?.[locale] ?? t("eventUnavailable")}
                </h2>
                {order.event.organizer_name && (
                  <p className="text-body-sm text-ink-subtle">
                    {order.event.organizer_name}
                  </p>
                )}
                <p className="text-body-md text-ink">
                  {formatDateTime(order.session.starts_at)}
                </p>
                {(order.event.venue_name || order.event.venue_address) && (
                  <p className="text-body-sm text-ink-muted">
                    {[
                      order.event.venue_name?.[locale],
                      order.event.venue_address?.[locale],
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
              </div>
              <dl className="grid gap-lg border-t border-border pt-lg sm:grid-cols-2 lg:grid-cols-4">
                <Field
                  label={t("createdAt")}
                  value={formatDateTime(order.created_at)}
                />
                <Field
                  label={t("paidAt")}
                  value={
                    order.paid_at ? formatDateTime(order.paid_at) : t("notPaid")
                  }
                />
                <Field
                  label={t("paymentMethod")}
                  value={order.payment?.method_name ?? t("notProvided")}
                />
                <Field
                  label={t("transactionCode")}
                  value={
                    order.payment?.provider_trans_id
                      ? formatDisplayCode("transaction", order.payment.provider_trans_id)
                      : t("noTransaction")
                  }
                  mono
                />
              </dl>
            </section>
            {order.status === "PENDING_PAYMENT" && (
              <div className="flex flex-col items-start gap-md bg-warning-surface p-lg text-body-sm text-ink">
                <p>
                  {isPaymentOpen && order.expires_at
                    ? t("paymentDue", {
                        date: formatDateTime(order.expires_at),
                      })
                    : t("paymentExpired")}
                </p>
                {canContinuePayment && order.payment?.pay_url && (
                  <a
                    href={order.payment.pay_url}
                    className={buttonVariants()}
                    onClick={(event) => {
                      if (!isPaymentStillValid()) {
                        event.preventDefault();
                        void query.refetch();
                      }
                    }}
                  >
                    {t("continuePayment")}
                  </a>
                )}
              </div>
            )}
            <div className="grid items-start gap-xl lg:grid-cols-12">
              <div className="flex min-w-0 flex-col gap-xl lg:col-span-8">
                <OrderTicketList order={order} />
                <OrderRefunds refunds={order.refunds} />
              </div>
              <aside
                aria-label={t("paymentAndRecipient")}
                className="flex min-w-0 flex-col gap-xl lg:col-span-4"
              >
                <OrderPaymentSummary order={order} />
                <OrderRecipient recipient={order.recipient} />
                {order.can_resend_tickets && (
                  <ResendTicketEmail orderId={order.id} />
                )}
              </aside>
            </div>
          </>
        )
      )}
    </Container>
  );
}

function Field({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-label-sm text-ink-subtle">{label}</dt>
      <dd
        className={
          mono
            ? "mt-xs font-mono text-code-md break-all text-ink"
            : "mt-xs text-body-sm break-words text-ink"
        }
      >
        {value}
      </dd>
    </div>
  );
}
