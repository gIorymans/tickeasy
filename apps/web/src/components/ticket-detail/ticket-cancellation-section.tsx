"use client";

import { useTranslations } from "next-intl";
import { RefundPolicySummary } from "@/components/events/refund-policy-summary";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { ticketCancelPath } from "@/config/routes";
import { useCancellationQuote, type CancellationView } from "@/hooks/use-cancellation-quote";
import type { RefundPolicy } from "@/types/event-detail";

/** The request button when the gateway allows it, otherwise why not (never a dead button). */
function CancellationAction({ view, ticketId }: { view: CancellationView; ticketId: string }) {
  const t = useTranslations("TicketDetail.cancel");

  switch (view.kind) {
    case "loading":
      return (
        <p role="status" className="text-body-sm text-ink-muted">
          {t("checking")}
        </p>
      );
    case "offline":
      return <p className="text-body-sm text-ink-muted">{t("offline")}</p>;
    case "error":
      return (
        <div role="alert" className="flex flex-col items-start gap-md bg-danger-surface p-lg">
          <p className="text-body-sm text-ink">{t("error")}</p>
          <Button variant="secondary" size="compact" onClick={view.retry}>
            {t("retry")}
          </Button>
        </div>
      );
    case "allowed":
      return (
        <ButtonLink href={ticketCancelPath(ticketId)} variant="secondary" className="self-start">
          {t("request")}
        </ButtonLink>
      );
    case "blocked":
      return <p className="text-body-sm text-ink">{t(`blocked.${view.reason ?? "unknown"}`)}</p>;
  }
}

interface TicketCancellationSectionProps {
  ticketId: string;
  orderId: string;
  /** Refund policy of the order (snapshot accepted at purchase). */
  policy: RefundPolicy;
}

/**
 * "Chính sách hủy vé" of a ticket still usable: the order's policy, then "Yêu cầu hủy vé" when the
 * gateway says the order can be cancelled now, or the reason it cannot (TASK 12; the request
 * itself is TASK 13).
 */
export function TicketCancellationSection({ ticketId, orderId, policy }: TicketCancellationSectionProps) {
  const t = useTranslations("TicketDetail.cancel");
  const view = useCancellationQuote(orderId);

  return (
    <section aria-labelledby="ticket-cancel-heading" className="flex flex-col gap-md">
      <h2 id="ticket-cancel-heading" className="text-headline-md text-ink">
        {t("heading")}
      </h2>
      <div className="-mx-margin-mobile flex flex-col gap-lg bg-surface p-lg md:mx-0 md:p-xl">
        <div className="flex max-w-reading-max flex-col gap-md">
          <RefundPolicySummary policy={policy} />
        </div>
        {/* Same measure as the tiers above, so their rates and the rule end on one edge. */}
        <div className="h-px max-w-reading-max bg-border" aria-hidden />
        <CancellationAction view={view} ticketId={ticketId} />
      </div>
    </section>
  );
}
