"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { OutcomeMessage } from "@/components/feedback/outcome-message";
import { OrderCode } from "@/components/orders/order-code";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { QR_OPEN_LEAD_MS } from "@/config/api";
import { bookingPaymentPath, bookingTicketsPath, ROUTES } from "@/config/routes";
import { toLocalDeadline, useIsPast } from "@/hooks/use-deadline";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import { useForgetSessionHold } from "@/hooks/use-payment-result";
import { useRouter } from "@/i18n/navigation";
import type { Reservation } from "@/types/booking";
import type { PaymentOrder, PaymentResult } from "@/types/payment";

const FULL_WIDTH_ON_PHONE = "w-full sm:w-auto";

/** Facts of the order inside an outcome block: the order code and, when known, the ticket email. */
function OrderFacts({ orderId, email }: { orderId: string; email?: string | null }) {
  const t = useTranslations("PaymentResult");
  return (
    <dl className="flex flex-col gap-md">
      <div className="flex flex-col gap-xs">
        <dt className="text-body-sm text-ink-muted">{t("orderCode")}</dt>
        <dd>
          <OrderCode code={orderId} />
        </dd>
      </div>
      {email && (
        <div className="flex flex-col gap-xs">
          <dt className="text-body-sm text-ink-muted">{t("ticketEmail")}</dt>
          <dd className="text-label-md break-all text-ink">{email}</dd>
        </div>
      )}
    </dl>
  );
}

/** One quiet line under the facts, e.g. that the page keeps updating. */
function Note({ children }: { children: ReactNode }) {
  return <p className="text-body-sm text-ink-muted">{children}</p>;
}

/**
 * "Tiếp tục thanh toán": the provider page of an order still waiting for payment, offered only
 * while the payment window the gateway reported is open.
 */
function ContinuePaymentLink({ order }: { order: PaymentOrder | null }) {
  const t = useTranslations("PaymentResult");
  const pending = order?.continuePayment ?? null;
  const deadline = pending?.expiresAt ? toLocalDeadline(pending.expiresAt, order?.clockOffsetMs ?? 0) : null;
  const isOver = useIsPast(deadline);
  if (!pending || isOver) return null;
  return (
    <ButtonLink href={pending.payUrl} variant="secondary" className={FULL_WIDTH_ON_PHONE}>
      {t("continuePayment")}
    </ButtonLink>
  );
}

/** Name of the method the order is paid with, or a neutral word before the order is read. */
function useProviderName(order: PaymentOrder | null): string {
  const t = useTranslations("PaymentResult");
  return order?.paymentMethodName ?? t("providerFallback");
}

/** "Đang xác nhận thanh toán với {provider}": no failure is reported while the gateway may still confirm. */
export function ConfirmingPanel({ order, isReconnecting }: { order: PaymentOrder | null; isReconnecting: boolean }) {
  const t = useTranslations("PaymentResult.confirming");
  const provider = useProviderName(order);
  return (
    <OutcomeMessage
      headingLevel={1}
      title={t("title", { provider })}
      body={t("body", { provider })}
      actions={<ContinuePaymentLink order={order} />}
    >
      {order && <OrderFacts orderId={order.id} />}
      {isReconnecting && <Note>{t("reconnecting")}</Note>}
    </OutcomeMessage>
  );
}

/** The grace period is over without an answer: the order is still being processed, email follows. */
export function ProcessingPanel({ order, isReconnecting }: { order: PaymentOrder | null; isReconnecting: boolean }) {
  const t = useTranslations("PaymentResult.processing");
  const email = order?.contactEmail;
  const provider = useProviderName(order);
  return (
    <OutcomeMessage
      headingLevel={1}
      title={t("title")}
      body={email ? t("body", { email, provider }) : t("bodyNoEmail", { provider })}
      actions={
        <>
          <ContinuePaymentLink order={order} />
          <ButtonLink href={ROUTES.orders} className={FULL_WIDTH_ON_PHONE}>
            {t("orders")}
          </ButtonLink>
        </>
      }
    >
      {order && <OrderFacts orderId={order.id} />}
      <Note>{isReconnecting ? t("reconnecting") : t("stillWatching")}</Note>
    </OutcomeMessage>
  );
}

/** When the check-in QR opens: 24 hours before the session (or already open). */
function QrOpenNote({ sessionStartsAt }: { sessionStartsAt: string }) {
  const t = useTranslations("PaymentResult.paid");
  const { formatDateTime } = useEventFormatters();
  const opensAt = Date.parse(sessionStartsAt) - QR_OPEN_LEAD_MS;
  const isOpen = useIsPast(opensAt);
  return (
    <Note>{isOpen ? t("qrOpen") : t("qrOpensAt", { time: formatDateTime(new Date(opensAt).toISOString()) })}</Note>
  );
}

export function PaidPanel({ order, calendar }: { order: PaymentOrder; calendar: ReactNode }) {
  const t = useTranslations("PaymentResult.paid");
  const provider = useProviderName(order);
  return (
    <OutcomeMessage
      headingLevel={1}
      tone="success"
      title={t("title")}
      footer={calendar}
      body={order.contactEmail ? t("body", { provider }) : t("bodyNoEmail", { provider })}
      actions={
        <ButtonLink href={ROUTES.myTickets} className={FULL_WIDTH_ON_PHONE}>
          {t("myTickets")}
        </ButtonLink>
      }
    >
      <OrderFacts orderId={order.id} email={order.contactEmail} />
      <QrOpenNote sessionStartsAt={order.sessionStartsAt} />
    </OutcomeMessage>
  );
}

type FailedResult = Extract<PaymentResult, { kind: "failed" }>;

/**
 * The payment failed or was cancelled. While the gateway still keeps the hold the buyer pays again
 * from step 3 (a new transaction); once it ends, the tickets are released and they choose again.
 */
export function FailedPanel({ order, result }: { order: PaymentOrder; result: FailedResult }) {
  const t = useTranslations("PaymentResult.failed");
  const router = useRouter();
  const forgetHold = useForgetSessionHold();
  const { formatTime } = useEventFormatters();
  const { hold } = result;
  const holdDeadline = hold ? toLocalDeadline(hold.expiresAt, hold.clockOffsetMs) : null;
  const isHoldOver = useIsPast(holdDeadline);
  const keptHold: Reservation | null = hold && !isHoldOver ? hold : null;
  const title = t(`${result.reason}Title`);
  const provider = useProviderName(order);

  if (keptHold) {
    return (
      <OutcomeMessage
        headingLevel={1}
        title={title}
        body={t(`${result.reason}Kept`, { time: formatTime(keptHold.expiresAt), provider })}
        actions={
          <Button onClick={() => router.push(bookingPaymentPath(keptHold.sessionId))} className={FULL_WIDTH_ON_PHONE}>
            {t("payAgain")}
          </Button>
        }
      />
    );
  }
  return (
    <OutcomeMessage
      headingLevel={1}
      title={title}
      body={t(`${result.reason}Released`, { provider })}
      actions={
        <ButtonLink
          href={bookingTicketsPath(order.sessionId)}
          onClick={() => forgetHold(order.sessionId)}
          className={FULL_WIDTH_ON_PHONE}
        >
          {t("chooseAgain")}
        </ButtonLink>
      }
    />
  );
}

type LateRefundResult = Extract<PaymentResult, { kind: "lateRefund" }>;

/** The provider confirmed after the hold ended and the tickets were gone: refunded 100% automatically. */
export function LateRefundPanel({ order, result }: { order: PaymentOrder; result: LateRefundResult }) {
  const t = useTranslations("PaymentResult.lateRefund");
  const { formatPrice } = useEventFormatters();
  const amount = formatPrice(result.refundAmount);
  const provider = useProviderName(order);
  return (
    <OutcomeMessage
      headingLevel={1}
      title={result.isRefunded ? t("refundedTitle") : t("title")}
      body={result.isRefunded ? t("refundedBody", { amount, provider }) : t("body", { amount, provider })}
      actions={
        <ButtonLink href={ROUTES.orders} className={FULL_WIDTH_ON_PHONE}>
          {t("track")}
        </ButtonLink>
      }
    >
      <OrderFacts orderId={order.id} />
    </OutcomeMessage>
  );
}

export function NotFoundPanel() {
  const t = useTranslations("PaymentResult.notFound");
  return (
    <OutcomeMessage
      headingLevel={1}
      title={t("title")}
      body={t("body")}
      actions={
        <ButtonLink href={ROUTES.orders} className={FULL_WIDTH_ON_PHONE}>
          {t("orders")}
        </ButtonLink>
      }
    />
  );
}
