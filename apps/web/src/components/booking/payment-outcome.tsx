"use client";

import { useTranslations } from "next-intl";
import { OutcomeMessage } from "@/components/feedback/outcome-message";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { bookingTicketsPath, ROUTES } from "@/config/routes";
import { usePaymentRedirect } from "@/hooks/use-payment";
import { useRouter } from "@/i18n/navigation";
import type { PaymentStage } from "@/stores/booking-store";
import { useBookingFlowHold } from "./booking-shell";

/**
 * Shown while the browser leaves for the provider page. The countdown is already down; a plain
 * link opens the page again when the browser did not follow the redirect.
 */
function PaymentHandoff({ payUrl }: { payUrl: string }) {
  const t = useTranslations("Booking.payment.handoff");
  usePaymentRedirect(payUrl);

  return (
    <OutcomeMessage
      headingLevel={1}
      title={t("title")}
      body={t("body")}
      actions={
        <a href={payUrl} className={buttonVariants({ variant: "secondary", className: "w-full sm:w-auto" })}>
          {t("open")}
        </a>
      }
    />
  );
}

/**
 * The gateway ended the hold or cancelled the event while the order was being created: nothing was
 * charged; the buyer chooses again. The stored hold is forgotten before leaving, so the next
 * visit to step 1 starts clean.
 */
function PaymentEnded({ kind, sessionId }: { kind: "holdEnded" | "eventCancelled"; sessionId: string }) {
  const t = useTranslations("Booking");
  const router = useRouter();
  const hold = useBookingFlowHold();
  const leaveTo = (href: string) => {
    hold.forget();
    router.push(href);
  };

  if (kind === "holdEnded") {
    return (
      <OutcomeMessage
        headingLevel={1}
        title={t("payment.holdEnded.title")}
        body={t("payment.holdEnded.body")}
        actions={
          <Button onClick={() => leaveTo(bookingTicketsPath(sessionId))} className="w-full sm:w-auto">
            {t("expired.action")}
          </Button>
        }
      />
    );
  }
  return (
    <OutcomeMessage
      headingLevel={1}
      title={t("payment.eventCancelled.title")}
      body={t("payment.eventCancelled.body")}
      actions={
        <Button onClick={() => leaveTo(ROUTES.home)} className="w-full sm:w-auto">
          {t("payment.eventCancelled.action")}
        </Button>
      }
    />
  );
}

/** Page content once step 3 has settled; see `PaymentStage`. */
export function PaymentOutcome({ stage, sessionId }: { stage: PaymentStage; sessionId: string }) {
  if (stage.kind === "handoff") return <PaymentHandoff payUrl={stage.payUrl} />;
  return <PaymentEnded kind={stage.kind} sessionId={sessionId} />;
}
