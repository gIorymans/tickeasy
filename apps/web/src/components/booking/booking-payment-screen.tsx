"use client";

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { InlineError } from "@/components/feedback/inline-error";
import { OutcomeMessage } from "@/components/feedback/outcome-message";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { bookingDetailsPath, bookingTicketsPath } from "@/config/routes";
import { useCheckout } from "@/hooks/use-checkout";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useCreatePayment, usePaymentMethods, usePaymentStage, type PayFailure } from "@/hooks/use-payment";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import type { Checkout } from "@/types/checkout";
import { BookingEventHeader } from "./booking-event-header";
import { BookingShell, useBookingFlowHold } from "./booking-shell";
import { BookingSkeleton } from "./booking-skeleton";
import { OrderSummary } from "./order-summary";
import { PayActionPanel, PayButton, type PayActionState } from "./pay-action";
import { PaymentMethodList } from "./payment-method-list";
import { PaymentOutcome } from "./payment-outcome";
import { PriceBreakdown } from "./price-breakdown";
import { PurchaseTermsField } from "./purchase-terms-field";
import { RecipientReview } from "./recipient-review";
import { RefundPolicyBrief } from "./refund-policy-brief";
import { BarSummaryButton, StickyBottomBar } from "./sticky-bottom-bar";
import { MobileSummaryAnchor, StickySummaryAside, SUMMARY_DESKTOP_QUERY, useSummaryAnchor } from "./summary-layout";

const MOBILE_SUMMARY_ID = "payment-summary";

/** Message of a refused payment attempt and, for a voucher, the way back to step 2. */
function useFailureNotice(failure: PayFailure | null, methodName: string, sessionId: string): ReactNode {
  const t = useTranslations("Booking.payment");
  const { formatPrice } = useEventFormatters();
  const apiMessage = useApiErrorMessage();
  if (!failure) return null;

  switch (failure.kind) {
    case "priceChanged":
      return (
        <InlineError
          message={t("failure.priceChanged", {
            previous: formatPrice(failure.previous),
            current: formatPrice(failure.current),
            method: methodName,
          })}
        />
      );
    case "voucherInvalid":
      return (
        <InlineError
          message={t("failure.voucherInvalid", { code: failure.code })}
          action={
            <ButtonLink href={bookingDetailsPath(sessionId)} variant="tertiary" className="-ml-sm">
              {t("back")}
            </ButtonLink>
          }
        />
      );
    case "unknown":
      return <InlineError message={apiMessage(failure.error) ?? t("failure.unknown", { method: methodName })} />;
    default:
      return <InlineError message={t(`failure.${failure.kind}`, { method: methodName })} />;
  }
}

/** Step 3 once the checkout is loaded. */
function PaymentReady({ checkout }: { checkout: Checkout }) {
  const t = useTranslations("Booking.payment");
  const tSummary = useTranslations("Booking.summary");
  const { formatPrice } = useEventFormatters();
  const isDesktop = useMediaQuery(SUMMARY_DESKTOP_QUERY);
  const methodsQuery = usePaymentMethods();
  const payment = useCreatePayment(checkout);
  const summaryAnchor = useSummaryAnchor();
  const termsRef = useRef<HTMLInputElement | null>(null);
  const failureRef = useRef<HTMLDivElement>(null);
  const [pickedCode, setPickedCode] = useState<string | null>(null);
  const [isTermsAccepted, setTermsAccepted] = useState(false);
  const [isTermsMissing, setTermsMissing] = useState(false);
  const [isRecipientMissing, setRecipientMissing] = useState(false);

  const methods = methodsQuery.data;
  // The picked method, or the first one when nothing was picked or the pick was switched off.
  const method = methods?.find((item) => item.code === pickedCode) ?? methods?.[0] ?? null;
  const methodName = method?.displayName ?? "";
  const ticketCount = checkout.lines.reduce((sum, line) => sum + line.quantity, 0);

  let disabledReason: string | null = null;
  if (!method) disabledReason = methodsQuery.isPending ? t("methodsLoading") : t("noMethod");

  const pay = () => {
    if (!method) return;
    if (!checkout.recipient) {
      setRecipientMissing(true);
      return;
    }
    if (!isTermsAccepted) {
      setTermsMissing(true);
      termsRef.current?.focus();
      return;
    }
    payment.pay(method.code);
  };

  const action: PayActionState = { method, isCreating: payment.isCreating, disabledReason, onPay: pay };
  const failureNotice = useFailureNotice(payment.failure, methodName, checkout.sessionId);
  const recipientNotice = isRecipientMissing && !checkout.recipient ? <InlineError message={t("failure.recipientMissing")} /> : null;
  const notice = recipientNotice ?? failureNotice;

  // On phones the button sits in the bottom bar, far from the message: bring the message into view.
  useEffect(() => {
    if (notice && !isDesktop) failureRef.current?.scrollIntoView({ block: "center" });
  }, [notice, isDesktop]);

  const terms = (
    <PurchaseTermsField
      isSelected={isTermsAccepted}
      onChange={(selected) => {
        setTermsAccepted(selected);
        if (selected) setTermsMissing(false);
      }}
      isInvalid={isTermsMissing}
      isDisabled={payment.isCreating}
      inputRef={termsRef}
    />
  );

  const summary = (headingId: string, footer?: ReactNode) => (
    <OrderSummary
      headingId={headingId}
      eventName={checkout.event.name}
      sessionStartsAt={checkout.sessionStartsAt}
      lines={checkout.lines}
    >
      <PriceBreakdown pricing={checkout.pricing} />
      <ButtonLink href={bookingDetailsPath(checkout.sessionId)} variant="tertiary" className="-ml-sm self-start">
        {checkout.pricing.voucher ? t("changeVoucher") : t("addVoucher")}
      </ButtonLink>
      {footer}
    </OrderSummary>
  );

  return (
    <>
      <BookingEventHeader
        eventSlug={checkout.event.slug}
        eventName={checkout.event.name}
        venueName={checkout.event.venueName}
        sessionId={checkout.sessionId}
        sessionStartsAt={checkout.sessionStartsAt}
      />
      <div className="grid gap-2xl lg:grid-cols-12 lg:gap-gutter-desktop">
        <div className="flex min-w-0 flex-col gap-2xl lg:col-span-8">
          <RecipientReview recipient={checkout.recipient} sessionId={checkout.sessionId} />
          {!isDesktop && (
            <MobileSummaryAnchor id={MOBILE_SUMMARY_ID} anchorRef={summaryAnchor.ref}>
              {summary("order-summary-heading")}
            </MobileSummaryAnchor>
          )}
          <PaymentMethodList
            methods={methods}
            isPending={methodsQuery.isPending}
            isError={methodsQuery.isError && !methods}
            isRetrying={methodsQuery.isFetching}
            onRetry={() => void methodsQuery.refetch()}
            selectedCode={method?.code ?? null}
            onSelect={setPickedCode}
            isDisabled={payment.isCreating}
          />
          <RefundPolicyBrief />
          {!isDesktop && (
            <div className="flex flex-col gap-md">
              {terms}
              {notice && (
                <div ref={failureRef} className="-mx-margin-mobile md:mx-0">
                  {notice}
                </div>
              )}
            </div>
          )}
          <ButtonLink href={bookingDetailsPath(checkout.sessionId)} variant="secondary" className="gap-sm self-start">
            <ArrowLeft size={18} aria-hidden />
            {t("back")}
          </ButtonLink>
        </div>
        {isDesktop && (
          <StickySummaryAside>
            {summary("order-summary-heading", <PayActionPanel action={action} terms={terms} failure={notice} />)}
          </StickySummaryAside>
        )}
      </div>
      {!isDesktop && (
        <StickyBottomBar>
          {/* "Thanh toán bằng MoMo" is wider than the space a 375px bar leaves next to the total: the
              total keeps its width and the button takes the rest, wrapping to two lines if needed. */}
          <BarSummaryButton
            amount={formatPrice(checkout.pricing.payable)}
            caption={disabledReason ?? tSummary("ticketCount", { count: ticketCount })}
            captionId="payment-bar-caption"
            srLabel={tSummary("open")}
            direction="down"
            aria-controls={MOBILE_SUMMARY_ID}
            onClick={summaryAnchor.show}
            className={method ? "flex-none" : undefined}
          />
          <PayButton
            action={action}
            className={method ? "min-w-0 flex-1 text-center whitespace-normal" : "shrink-0"}
          />
        </StickyBottomBar>
      )}
    </>
  );
}

/** Loads the hold's checkout, with its loading and failed states. */
function PaymentContent({ reservationId }: { reservationId: string }) {
  const t = useTranslations("Booking");
  const tPages = useTranslations("Pages");
  const query = useCheckout(reservationId, "always");
  const { error } = query;
  const isHoldGone = isApiError(error) && error.code === API_ERROR_CODES.reservationNotFound;

  // A hold the gateway no longer knows is reported by the booking frame once re-checked. Step 3 waits
  // for the fresh read so the buyer never confirms totals cached on step 2.
  if (query.isPending || isHoldGone || (query.isFetching && !query.isFetchedAfterMount)) return <BookingSkeleton />;
  if (query.isError && !query.data) {
    return (
      <>
        <h1 className="sr-only">{tPages("bookingPayment")}</h1>
        <InlineError
          message={t("details.loadError")}
          action={
            <Button variant="secondary" onClick={() => void query.refetch()} disabled={query.isFetching}>
              {query.isFetching ? t("retrying") : t("retry")}
            </Button>
          }
        />
      </>
    );
  }
  return <PaymentReady checkout={query.data} />;
}

function BookingPaymentContent({ sessionId }: { sessionId: string }) {
  const t = useTranslations("Booking");
  const { state } = useBookingFlowHold();
  const stage = usePaymentStage();

  if (stage) return <PaymentOutcome stage={stage} sessionId={sessionId} />;
  if (state.kind !== "active") {
    return (
      <OutcomeMessage
        headingLevel={1}
        title={t("details.noHoldTitle")}
        body={t("payment.noHoldBody")}
        actions={
          <ButtonLink href={bookingTicketsPath(sessionId)} className="w-full sm:w-auto">
            {t("details.noHoldAction")}
          </ButtonLink>
        }
      />
    );
  }
  return <PaymentContent reservationId={state.reservation.id} />;
}

/**
 * Booking step 3 "Thanh toán" (TASK 09): the final order and recipient with links back to step 2,
 * the purchase terms tick, the active payment methods and "Thanh toán bằng MoMo", which creates the
 * order with an idempotency key and hands the browser over to MoMo. Reads the session from the URL,
 * so it renders inside a `<Suspense>` boundary.
 */
export function BookingPaymentScreen() {
  const { sessionId } = useParams<{ sessionId: string }>();
  return (
    <BookingShell sessionId={sessionId} step="payment">
      <BookingPaymentContent sessionId={sessionId} />
    </BookingShell>
  );
}
