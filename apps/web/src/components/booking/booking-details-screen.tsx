"use client";

import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { InlineError } from "@/components/feedback/inline-error";
import { OutcomeMessage } from "@/components/feedback/outcome-message";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { bookingPaymentPath, bookingTicketsPath } from "@/config/routes";
import { useCheckout, useContinueToPayment, useVoucher } from "@/hooks/use-checkout";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useSession } from "@/hooks/use-session";
import { useRouter } from "@/i18n/navigation";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { initialRecipientValues, recipientFromForm, type RecipientFormValues } from "@/lib/booking/recipient-form";
import type { Account } from "@/types/account";
import type { Checkout } from "@/types/checkout";
import { BookingEventHeader } from "./booking-event-header";
import { BookingShell, useBookingFlowHold } from "./booking-shell";
import { BookingSkeleton } from "./booking-skeleton";
import { ContinueActionPanel, ContinueButton, type ContinueActionState } from "./continue-action";
import { OrderSummary } from "./order-summary";
import { PriceBreakdown } from "./price-breakdown";
import { RecipientForm } from "./recipient-form";
import { RefundPolicyBrief } from "./refund-policy-brief";
import { BarSummaryButton, StickyBottomBar } from "./sticky-bottom-bar";
import { FreeOrderNote, VoucherField } from "./voucher-field";

const RECIPIENT_FORM_ID = "recipient-form";
const MOBILE_SUMMARY_ID = "checkout-summary";
/** Same breakpoint as Tailwind `lg`, where the summary moves to the right column. */
const DESKTOP_QUERY = "(min-width: 1024px)";

/** Step 2 once the checkout and the account are loaded. */
function CheckoutReady({ checkout, account }: { checkout: Checkout; account: Account | null }) {
  const t = useTranslations("Booking.details");
  const tSummary = useTranslations("Booking.summary");
  const router = useRouter();
  const { formatPrice } = useEventFormatters();
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const voucher = useVoucher(checkout.reservationId);
  const proceed = useContinueToPayment(checkout.reservationId, () => router.push(bookingPaymentPath(checkout.sessionId)));
  const requiresIdCard = checkout.event.isIdentityCheckRequired;
  const failureRef = useRef<HTMLDivElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);

  const failureMessage = proceed.failure ? t(`continueFailure.${proceed.failure.kind}`) : null;
  const action: ContinueActionState = {
    formId: RECIPIENT_FORM_ID,
    isSubmitting: proceed.isSubmitting,
    failureMessage,
  };
  const ticketCount = checkout.lines.reduce((sum, line) => sum + line.quantity, 0);

  // On phones the button sits in the bottom bar, far from the message: bring the message into view.
  useEffect(() => {
    if (failureMessage && !isDesktop) failureRef.current?.scrollIntoView({ block: "center" });
  }, [failureMessage, isDesktop]);

  const submit = (values: RecipientFormValues) =>
    proceed.submit({ recipient: recipientFromForm(values, requiresIdCard), updateProfile: values.updateProfile });

  const showSummary = () => {
    summaryRef.current?.scrollIntoView({ block: "start" });
    summaryRef.current?.focus({ preventScroll: true });
  };

  const summary = (headingId: string, footer?: ReactNode) => (
    <OrderSummary
      headingId={headingId}
      eventName={checkout.event.name}
      sessionStartsAt={checkout.sessionStartsAt}
      lines={checkout.lines}
    >
      {checkout.isFreeOrder ? (
        <FreeOrderNote />
      ) : (
        <VoucherField applied={checkout.pricing.voucher} voucher={voucher} />
      )}
      <PriceBreakdown pricing={checkout.pricing} />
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
          <RecipientForm
            formId={RECIPIENT_FORM_ID}
            account={account}
            defaultValues={initialRecipientValues(checkout.recipient, account)}
            requiresIdCard={requiresIdCard}
            isSubmitting={proceed.isSubmitting}
            serverInvalidFields={proceed.failure?.kind === "invalid" ? proceed.failure.fields : null}
            onSubmit={submit}
            onEdit={proceed.dismissFailure}
          />
          {!isDesktop && failureMessage && (
            <div ref={failureRef} className="-mx-margin-mobile md:mx-0">
              <InlineError message={failureMessage} />
            </div>
          )}
          {!isDesktop && (
            <div
              id={MOBILE_SUMMARY_ID}
              ref={summaryRef}
              tabIndex={-1}
              className="scroll-mt-[calc(var(--spacing-4xl)+56px+var(--spacing-md))] outline-none"
            >
              {summary("order-summary-heading")}
            </div>
          )}
          <RefundPolicyBrief policy={checkout.event.refundPolicy} eventSlug={checkout.event.slug} />
          <ButtonLink href={bookingTicketsPath(checkout.sessionId)} variant="tertiary" className="-ml-sm self-start">
            {t("back")}
          </ButtonLink>
        </div>
        {isDesktop && (
          <aside className="lg:col-span-4">
            {/* Sticks below the header and the hold timer; scrolls on its own when taller than the
                window so "Tiếp tục" stays reachable. The outer half of each stub notch is clipped:
                it has the page colour anyway. */}
            <div className="sticky top-[calc(var(--spacing-4xl)+56px+var(--spacing-xl))] max-h-[calc(100dvh-var(--spacing-4xl)-56px-var(--spacing-xl)*2)] overflow-x-hidden overflow-y-auto">
              {summary("order-summary-heading", <ContinueActionPanel action={action} />)}
            </div>
          </aside>
        )}
      </div>
      {!isDesktop && (
        <StickyBottomBar>
          <BarSummaryButton
            amount={formatPrice(checkout.pricing.payable)}
            caption={tSummary("payableCaption", { count: ticketCount })}
            captionId="checkout-bar-caption"
            srLabel={tSummary("open")}
            direction="down"
            aria-controls={MOBILE_SUMMARY_ID}
            onClick={showSummary}
          />
          <ContinueButton action={action} className="shrink-0" />
        </StickyBottomBar>
      )}
    </>
  );
}

/** Loads the hold's checkout and the account, with their loading and failed states. */
function CheckoutContent({ reservationId }: { reservationId: string }) {
  const t = useTranslations("Booking");
  const tPages = useTranslations("Pages");
  const query = useCheckout(reservationId);
  const session = useSession();
  const { error } = query;
  const isHoldGone = isApiError(error) && error.code === API_ERROR_CODES.reservationNotFound;

  // A hold the gateway no longer knows is reported by the booking frame once re-checked.
  if (query.isPending || session.status === "loading" || isHoldGone) return <BookingSkeleton />;
  if (query.isError && !query.data) {
    return (
      <>
        <h1 className="sr-only">{tPages("bookingDetails")}</h1>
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
  return <CheckoutReady checkout={query.data} account={session.account} />;
}

function BookingDetailsContent({ sessionId }: { sessionId: string }) {
  const t = useTranslations("Booking.details");
  const { state } = useBookingFlowHold();

  if (state.kind !== "active") {
    return (
      <OutcomeMessage
        headingLevel={1}
        title={t("noHoldTitle")}
        body={t("noHoldBody")}
        actions={
          <ButtonLink href={bookingTicketsPath(sessionId)} className="w-full sm:w-auto">
            {t("noHoldAction")}
          </ButtonLink>
        }
      />
    );
  }
  return <CheckoutContent reservationId={state.reservation.id} />;
}

/**
 * Booking step 2 "Thông tin" (TASK 08): ticket recipient, the order's voucher and the total priced
 * by the gateway, under the shared hold countdown. Reads the session from the URL, so it renders
 * inside a `<Suspense>` boundary.
 */
export function BookingDetailsScreen() {
  const { sessionId } = useParams<{ sessionId: string }>();
  return (
    <BookingShell sessionId={sessionId} step="details">
      <BookingDetailsContent sessionId={sessionId} />
    </BookingShell>
  );
}
