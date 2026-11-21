"use client";

import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { OrderSummary } from "@/components/booking/order-summary";
import { PriceBreakdown } from "@/components/booking/price-breakdown";
import { Container } from "@/components/layout/container";
import { usePaymentResult, type PaymentResultView } from "@/hooks/use-payment-result";
import type { CalendarEntry } from "@/lib/calendar/session-calendar";
import type { PaymentOrder } from "@/types/payment";
import { AddToCalendar } from "./add-to-calendar";
import {
  ConfirmingPanel,
  FailedPanel,
  LateRefundPanel,
  NotFoundPanel,
  PaidPanel,
  ProcessingPanel,
} from "./payment-result-panels";
import { PaymentResultSkeleton } from "./payment-result-skeleton";

type ResultTitleKey =
  | "notFound.title"
  | "confirming.title"
  | "processing.title"
  | "paid.title"
  | "failed.failedTitle"
  | "failed.cancelledTitle"
  | "failed.expiredTitle"
  | "lateRefund.title"
  | "lateRefund.refundedTitle";

/** Message key of the block the page shows, read out when it changes. */
function viewTitleKey(view: PaymentResultView): ResultTitleKey | null {
  switch (view.kind) {
    case "loading":
      return null;
    case "notFound":
      return "notFound.title";
    case "confirming":
      return "confirming.title";
    case "processing":
      return "processing.title";
    case "final": {
      const { result } = view.order;
      if (result.kind === "failed") return `failed.${result.reason}Title`;
      if (result.kind === "lateRefund") return result.isRefunded ? "lateRefund.refundedTitle" : "lateRefund.title";
      return "paid.title";
    }
  }
}

function useCalendarEntry(order: PaymentOrder): CalendarEntry {
  const t = useTranslations("PaymentResult.calendar");
  return {
    uid: `${order.id}@tickeasy`,
    title: order.event.name,
    startsAt: order.sessionStartsAt,
    endsAt: order.sessionEndsAt,
    location: [order.event.venueName, order.event.venueAddress].filter(Boolean).join(", "),
    description: t("description", { code: order.id }),
  };
}

function PaidContent({ order }: { order: PaymentOrder }) {
  const entry = useCalendarEntry(order);
  return <PaidPanel order={order} calendar={<AddToCalendar entry={entry} fileName={`tickeasy-${order.id}.ics`} />} />;
}

function ResultPanel({ view }: { view: Exclude<PaymentResultView, { kind: "loading" }> }) {
  switch (view.kind) {
    case "notFound":
      return <NotFoundPanel />;
    case "confirming":
      return <ConfirmingPanel order={view.order} isReconnecting={view.isReconnecting} />;
    case "processing":
      return <ProcessingPanel order={view.order} isReconnecting={view.isReconnecting} />;
    case "final": {
      const { order } = view;
      const { result } = order;
      if (result.kind === "paid") return <PaidContent order={order} />;
      if (result.kind === "failed") return <FailedPanel order={order} result={result} />;
      if (result.kind === "lateRefund") return <LateRefundPanel order={order} result={result} />;
      return null;
    }
  }
}

function orderOf(view: PaymentResultView): PaymentOrder | null {
  return view.kind === "final" || view.kind === "confirming" || view.kind === "processing" ? view.order : null;
}

/**
 * Payment result (TASK 10), where MoMo sends the browser back. The redirect parameters are ignored:
 * the page asks the gateway for the order until it is paid, failed or refunded, shows the order
 * summary next to the outcome, and reads the outcome out when it changes. Reads the order from the
 * URL, so it renders inside a `<Suspense>` boundary.
 */
export function PaymentResultScreen() {
  const { orderId } = useParams<{ orderId: string }>();
  const t = useTranslations("PaymentResult");
  const view = usePaymentResult(orderId);
  const order = orderOf(view);
  const titleKey = viewTitleKey(view);

  return (
    <Container className="py-xl md:py-2xl">
      {view.kind === "loading" ? (
        <PaymentResultSkeleton />
      ) : (
        <div className="grid items-start gap-2xl lg:grid-cols-12 lg:gap-gutter-desktop">
          <div className="flex min-w-0 flex-col gap-xl lg:col-span-8">
            <ResultPanel view={view} />
          </div>
          {order && (
            <OrderSummary
              headingId="payment-result-summary-heading"
              eventName={order.event.name}
              sessionStartsAt={order.sessionStartsAt}
              lines={order.lines}
              className="lg:col-span-4"
            >
              <PriceBreakdown pricing={order.pricing} />
            </OrderSummary>
          )}
        </div>
      )}
      <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {titleKey ? t(titleKey, { provider: order?.paymentMethodName ?? t("providerFallback") }) : ""}
      </p>
    </Container>
  );
}
