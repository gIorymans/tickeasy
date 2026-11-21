"use client";

import { ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { ticketDetailPath } from "@/config/routes";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import { Link } from "@/i18n/navigation";
import { venueLine } from "@/lib/tickets/ticket-groups";
import type { TicketDetail } from "@/types/ticket";

export function CancelBackLink({ ticketId }: { ticketId: string }) {
  const t = useTranslations("CancelTicket");
  return (
    <Link
      href={ticketDetailPath(ticketId)}
      className="-ml-sm inline-flex min-h-tap-min items-center gap-xs self-start px-sm text-label-md text-ink underline-offset-4 hover:underline"
    >
      <ChevronLeft aria-hidden size={20} strokeWidth={1.75} />
      {t("back")}
    </Link>
  );
}

/** Back to the ticket, the screen title, then which event and session the order is for. */
export function CancelTicketHeader({ detail }: { detail: TicketDetail }) {
  const t = useTranslations("CancelTicket");
  const { describeDate, formatTime } = useEventFormatters();
  const { group, ticket } = detail;
  const startsAt = group.session.startsAt;

  return (
    <header className="flex flex-col gap-xs">
      <CancelBackLink ticketId={ticket.id} />
      <h1 className="text-headline-md text-ink">{t("heading")}</h1>
      <p className="text-headline-sm break-words text-ink">{group.event.name}</p>
      <p className="text-body-sm text-ink-subtle">
        {/* Date and time wrap as whole pieces: "7:30" never splits from "PM". */}
        <span className="whitespace-nowrap">{describeDate(startsAt).longDate}</span> ·{" "}
        <span className="whitespace-nowrap">{formatTime(startsAt)}</span>
        {venueLine(group.event) && ` · ${venueLine(group.event)}`}
      </p>
    </header>
  );
}
