"use client";

import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { RefundPolicySummary } from "@/components/events/refund-policy-summary";
import { InlineError } from "@/components/feedback/inline-error";
import { StatusMessage } from "@/components/feedback/status-message";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { ROUTES, ticketDetailPath } from "@/config/routes";
import { useCancelTicket, type CancelAction, type CancelContent } from "@/hooks/use-cancel-ticket";
import type { TicketDetail } from "@/types/ticket";
import { CancelBackLink, CancelTicketHeader } from "./cancel-ticket-header";
import { CancelContentSkeleton, CancelTicketSkeleton } from "./cancel-ticket-skeleton";
import { CancellationBlocked } from "./cancellation-blocked";
import { CancellationStatus } from "./cancellation-status";
import { CancellationTicketList } from "./cancellation-ticket-list";
import { RefundPreview } from "./refund-preview";

/** "Chính sách hủy vé của đơn": the snapshot the buyer accepted when buying. */
function OrderPolicy({ detail }: { detail: TicketDetail }) {
  const t = useTranslations("CancelTicket.policy");
  if (!detail.refundPolicy) return null;
  return (
    <section aria-labelledby="cancel-policy-heading" className="flex flex-col gap-md">
      <h2 id="cancel-policy-heading" className="text-headline-md text-ink">
        {t("heading")}
      </h2>
      <div className="-mx-margin-mobile flex flex-col gap-md bg-surface p-lg md:mx-0 md:p-xl">
        <RefundPolicySummary policy={detail.refundPolicy} />
      </div>
    </section>
  );
}

/** Offline is information (nothing went wrong); a failed read is an error with its retry. */
function Notice({ message, isOffline, onRetry }: { message: string; isOffline: boolean; onRetry?: () => void }) {
  const t = useTranslations("CancelTicket.error");
  const retry = onRetry && (
    <Button variant="secondary" size="compact" onClick={onRetry}>
      {t("retry")}
    </Button>
  );
  if (!isOffline) return <InlineError message={message} action={retry} />;
  return (
    <div role="status" className="flex flex-col items-start gap-md bg-info-surface p-lg lg:w-2/3">
      <p className="text-body-sm text-ink">{message}</p>
      {retry}
    </div>
  );
}

interface ContentProps {
  detail: TicketDetail;
  content: CancelContent;
  action: CancelAction;
}

/**
 * Below the header. Phones: one column, tickets, then the refund and the request button, then the
 * policy. Desktop: tickets and policy on 7 columns, the refund on the right 5.
 */
function Content({ detail, content, action }: ContentProps) {
  const t = useTranslations("CancelTicket");
  const ticketId = detail.ticket.id;

  switch (content.kind) {
    case "loading":
      return <CancelContentSkeleton />;
    case "offline":
      return <Notice message={t("offline")} isOffline />;
    case "error":
      return <Notice message={t("error.load")} isOffline={false} onRetry={content.retry} />;
    case "status":
      return (
        <div className="lg:w-2/3">
          <CancellationStatus ticketId={ticketId} cancellation={content.cancellation} takeFocus={action.isDone} />
        </div>
      );
    case "voided":
      return (
        <section className="-mx-margin-mobile flex flex-col items-start gap-md bg-surface p-lg md:mx-0 md:p-xl lg:w-2/3">
          <h2 className="text-headline-sm text-ink">{t("voided.title")}</h2>
          <p className="max-w-reading-max text-body-md text-ink">{t("voided.body")}</p>
          <ButtonLink href={ticketDetailPath(ticketId)} variant="secondary">
            {t("back")}
          </ButtonLink>
        </section>
      );
    case "quote": {
      const { quote } = content;
      const rejection = action.rejection;
      return (
        <div className="flex flex-col gap-2xl lg:grid lg:grid-cols-12 lg:items-start lg:gap-x-gutter-desktop">
          <div className="lg:col-span-7">
            <CancellationTicketList tickets={quote.tickets} isCancellable={quote.isCancellable && !rejection} />
          </div>
          <div className="lg:col-span-5 lg:col-start-8 lg:row-span-2 lg:row-start-1">
            {quote.isCancellable && !rejection ? (
              <RefundPreview quote={quote} action={action} />
            ) : (
              <CancellationBlocked
                ticketId={ticketId}
                reason={rejection ? (rejection.reason ?? quote.blockedReason) : quote.blockedReason}
                wasRejected={rejection !== null}
              />
            )}
          </div>
          <div className="lg:col-span-7">
            <OrderPolicy detail={detail} />
          </div>
        </div>
      );
    }
  }
}

/**
 * "Yêu cầu hủy vé" (TASK 13, FR29), opened from the ticket detail: which tickets go, how much comes
 * back to MoMo and until when, the confirmation, then the refund state.
 */
export function CancelTicketScreen() {
  const t = useTranslations("CancelTicket");
  const tTicket = useTranslations("TicketDetail");
  const params = useParams<{ ticketId: string }>();
  const { view, action } = useCancelTicket(params.ticketId);

  if (view.kind === "notFound" || view.kind === "forbidden") {
    return (
      <StatusMessage
        title={tTicket(`${view.kind}.title`)}
        description={tTicket(`${view.kind}.body`)}
        actions={
          <ButtonLink href={ROUTES.myTickets} variant="secondary">
            {tTicket("back")}
          </ButtonLink>
        }
      />
    );
  }

  return (
    <Container className="py-lg md:py-2xl">
      {view.kind === "loading" && <CancelTicketSkeleton />}
      {view.kind === "error" && (
        <div className="flex flex-col gap-lg lg:w-2/3">
          <header className="flex flex-col gap-xs">
            <CancelBackLink ticketId={params.ticketId} />
            <h1 className="text-headline-md text-ink">{t("heading")}</h1>
          </header>
          <Notice
            message={view.isOffline ? t("error.ticketOffline") : t("error.load")}
            isOffline={view.isOffline}
            onRetry={view.retry}
          />
        </div>
      )}
      {view.kind === "ready" && (
        <div className="flex flex-col gap-2xl">
          <CancelTicketHeader detail={view.detail} />
          <Content detail={view.detail} content={view.content} action={action} />
        </div>
      )}
    </Container>
  );
}
