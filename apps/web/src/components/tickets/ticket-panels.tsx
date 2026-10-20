"use client";

import { useTranslations } from "next-intl";
import { InlineError } from "@/components/feedback/inline-error";
import { Button } from "@/components/ui/button";
import type { PastTicketsView, UpcomingTicketsView } from "@/hooks/use-my-tickets";
import { MyTicketsEmpty } from "./my-tickets-empty";
import { MyTicketsSkeleton } from "./my-tickets-skeleton";
import { PastTicketSection, UpcomingTicketSections } from "./ticket-sections";

function RetryButton({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("MyTickets.error");
  return (
    <Button variant="secondary" size="compact" onClick={onRetry}>
      {t("retry")}
    </Button>
  );
}

/**
 * Being offline is a state of the device, not a failure of the service: an `info` line
 * (DESIGN.md Colors) with a way to try again once the connection is back.
 */
function OfflineMessage({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="status" className="flex flex-col items-start gap-md bg-info-surface p-lg">
      <p className="text-body-sm text-ink">{message}</p>
      <RetryButton onRetry={onRetry} />
    </div>
  );
}

interface UpcomingTicketsPanelProps {
  view: UpcomingTicketsView;
  /** Whether the account has past tickets, to word the empty state; null while unknown. */
  hasPastTickets: boolean | null;
}

export function UpcomingTicketsPanel({ view, hasPastTickets }: UpcomingTicketsPanelProps) {
  const t = useTranslations("MyTickets.error");

  if (view.kind === "loading") return <MyTicketsSkeleton />;
  if (view.kind === "error") {
    if (view.isOffline) return <OfflineMessage message={t("upcomingOffline")} onRetry={view.retry} />;
    return <InlineError message={t("upcoming")} action={<RetryButton onRetry={view.retry} />} />;
  }
  if (view.groups.length === 0) {
    if (hasPastTickets === null) return <MyTicketsSkeleton />;
    return <MyTicketsEmpty kind={hasPastTickets ? "noUpcoming" : "none"} />;
  }
  return <UpcomingTicketSections groups={view.groups} now={view.now} />;
}

export function PastTicketsPanel({ view }: { view: PastTicketsView }) {
  const t = useTranslations("MyTickets");

  if (view.kind === "loading") return <MyTicketsSkeleton />;
  if (view.kind === "error") {
    if (view.isOffline) return <OfflineMessage message={t("error.pastOffline")} onRetry={view.retry} />;
    return <InlineError message={t("error.past")} action={<RetryButton onRetry={view.retry} />} />;
  }
  if (view.groups.length === 0) return <MyTicketsEmpty kind="noPast" />;

  return (
    <div className="flex flex-col gap-xl">
      <PastTicketSection groups={view.groups} now={view.now} />
      {view.isNextError ? (
        <InlineError message={t("error.more")} action={<RetryButton onRetry={view.fetchNext} />} />
      ) : (
        view.hasNext && (
          <Button variant="secondary" disabled={view.isFetchingNext} onClick={view.fetchNext} className="self-start">
            {view.isFetchingNext ? t("loadingMore") : t("loadMore")}
          </Button>
        )
      )}
    </div>
  );
}
