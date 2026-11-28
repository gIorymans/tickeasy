"use client";

import { ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { InlineError } from "@/components/feedback/inline-error";
import { StatusMessage } from "@/components/feedback/status-message";
import { Container } from "@/components/layout/container";
import { TicketNotices } from "@/components/tickets/ticket-notices";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { StubPerforation } from "@/components/ui/stub-perforation";
import { ROUTES } from "@/config/routes";
import { useTicketDetail, type QrPanelView, type TicketDetailView } from "@/hooks/use-ticket-detail";
import { Link } from "@/i18n/navigation";
import { qrStateTag } from "@/lib/tickets/ticket-detail";
import { ticketDisplayStatus } from "@/lib/tickets/ticket-groups";
import type { TicketDetail, TicketDisplayStatus } from "@/types/ticket";
import { EntryGuideSection } from "./entry-guide-section";
import { TicketCancellationSection } from "./ticket-cancellation-section";
import { TicketDetailSkeleton } from "./ticket-detail-skeleton";
import { TicketInfo } from "./ticket-info";
import { TicketQrPanel } from "./ticket-qr-panel";

const HEADING_ID = "ticket-detail-heading";

function BackLink() {
  const t = useTranslations("TicketDetail");
  return (
    <Link
      href={ROUTES.myTickets}
      className="-ml-sm inline-flex min-h-tap-min items-center gap-xs self-start px-sm text-label-md text-ink underline-offset-4 hover:underline"
    >
      <ChevronLeft aria-hidden size={20} strokeWidth={1.75} />
      {t("back")}
    </Link>
  );
}

/**
 * Tag of the ticket: the gateway's QR state when known (it is the fresher), otherwise the tag the
 * ticket list would show.
 */
function displayStatus(detail: TicketDetail, qr: QrPanelView, now: number): TicketDisplayStatus {
  if (qr.kind === "state") {
    const tag = qrStateTag(qr.state);
    if (tag) return tag;
    if (qr.state.kind === "active") return "valid";
  }
  return ticketDisplayStatus(detail.ticket, detail.group, now);
}

function ReadyContent({ view }: { view: Extract<TicketDetailView, { kind: "ready" }> }) {
  const { detail, qr, now } = view;
  const { group, ticket } = detail;
  const status = displayStatus(detail, qr, now);
  // Entry and cancellation only concern a ticket that can still be used at the gate.
  const isUsable = status === "valid" || status === "locked";

  return (
    <div className="flex flex-col gap-2xl lg:w-3/4">
      <div className="flex flex-col gap-lg">
        <header className="flex flex-col gap-xs">
          <BackLink />
          <h1 id={HEADING_ID} className="text-headline-sm break-words text-ink md:text-headline-md">
            {group.event.name}
          </h1>
        </header>
        <TicketNotices group={group} />
        {/* Ticket stub shape (DESIGN.md Shapes): the QR stub comes first on phones, so the code is
            on the first screen (DESIGN.md Layout, Chi tiết vé), and moves to the right on desktop. */}
        <article aria-labelledby={HEADING_ID} className="flex flex-col rounded-md bg-surface md:flex-row-reverse">
          <div className="flex justify-center px-xs pt-[20px] pb-lg md:w-[376px] md:shrink-0 md:p-xl">
            <TicketQrPanel ticketId={ticket.id} eventSlug={group.event.slug} view={qr} />
          </div>
          <StubPerforation orientation="responsive" />
          <div className="min-w-0 px-[20px] pt-sm pb-[20px] md:flex-1 md:p-xl">
            <TicketInfo detail={detail} status={status} isUsable={isUsable} />
          </div>
        </article>
      </div>
      {isUsable && detail.isComplete && <EntryGuideSection detail={detail} now={now} />}
      {isUsable && detail.refundPolicy && !group.isCancelled && (
        <TicketCancellationSection ticketId={ticket.id} orderId={ticket.orderId} />
      )}
    </div>
  );
}

/**
 * Ticket detail (TASK 12, FR28): the dynamic QR code on top, on the first screen, then the session,
 * seat, gate, codes, gate guidance and the cancellation policy. Works offline from the ticket wallet.
 */
export function TicketDetailScreen() {
  const t = useTranslations("TicketDetail");
  const tPages = useTranslations("Pages");
  const params = useParams<{ ticketId: string }>();
  const view = useTicketDetail(params.ticketId);

  if (view.kind === "notFound" || view.kind === "forbidden") {
    return (
      <StatusMessage
        title={t(`${view.kind}.title`)}
        description={t(`${view.kind}.body`)}
        actions={
          <ButtonLink href={ROUTES.myTickets} variant="secondary">
            {t("back")}
          </ButtonLink>
        }
      />
    );
  }

  return (
    <Container className="py-lg md:py-2xl">
      {view.kind === "loading" && <TicketDetailSkeleton />}
      {view.kind === "error" && (
        <div className="flex flex-col gap-lg lg:w-3/4">
          <header className="flex flex-col gap-xs">
            <BackLink />
            <h1 className="text-headline-md text-ink">{tPages("ticketDetail")}</h1>
          </header>
          {view.isOffline ? (
            <div role="status" className="flex flex-col items-start gap-md bg-info-surface p-lg">
              <p className="text-body-sm text-ink">{t("error.offline")}</p>
              <Button variant="secondary" size="compact" onClick={view.retry}>
                {t("error.retry")}
              </Button>
            </div>
          ) : (
            <InlineError
              message={t("error.load")}
              action={
                <Button variant="secondary" size="compact" onClick={view.retry}>
                  {t("error.retry")}
                </Button>
              }
            />
          )}
        </div>
      )}
      {view.kind === "ready" && <ReadyContent view={view} />}
    </Container>
  );
}
