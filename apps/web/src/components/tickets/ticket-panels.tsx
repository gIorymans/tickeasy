"use client";

import { useTranslations } from "next-intl";
import { InlineError } from "@/components/feedback/inline-error";
import { Button } from "@/components/ui/button";
import type { PastTicketsView, UpcomingTicketsView } from "@/hooks/use-my-tickets";
import { filterTicketCards } from "@/lib/tickets/ticket-groups";
import type { TicketGroup } from "@/types/ticket";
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

/**
 * While searching: how many tickets match, read out as the list narrows, or a line saying none do
 * with a way back to the whole list.
 */
function SearchResult({ term, count, onClear }: { term: string; count: number; onClear: () => void }) {
  const t = useTranslations("MyTickets.search");
  return (
    <div role="status" className="flex flex-col items-start gap-md">
      {count > 0 ? (
        <p className="text-body-sm text-ink-muted">{t("resultCount", { count })}</p>
      ) : (
        <div className="flex w-full flex-col items-start gap-md bg-surface p-xl">
          <p className="text-headline-sm break-words text-ink">{t("noMatch", { term: term.trim() })}</p>
          <Button variant="secondary" size="compact" onClick={onClear}>
            {t("clear")}
          </Button>
        </div>
      )}
    </div>
  );
}

/** The cards matching the search, and whether a search is on at all. */
function searchCards(cards: TicketGroup[], term: string) {
  const isSearching = term.trim() !== "";
  return { isSearching, matches: isSearching ? filterTicketCards(cards, term) : cards };
}

interface SearchProps {
  /** Ticket code or event name typed in the search field; empty shows every ticket. */
  searchTerm: string;
  onClearSearch: () => void;
}

interface UpcomingTicketsPanelProps extends SearchProps {
  view: UpcomingTicketsView;
  /** Whether the account has past tickets, to word the empty state; null while unknown. */
  hasPastTickets: boolean | null;
}

export function UpcomingTicketsPanel({ view, hasPastTickets, searchTerm, onClearSearch }: UpcomingTicketsPanelProps) {
  const t = useTranslations("MyTickets.error");

  if (view.kind === "loading") return <MyTicketsSkeleton />;
  if (view.kind === "error") {
    if (view.isOffline) return <OfflineMessage message={t("upcomingOffline")} onRetry={view.retry} />;
    return <InlineError message={t("upcoming")} action={<RetryButton onRetry={view.retry} />} />;
  }
  if (view.cards.length === 0) {
    if (hasPastTickets === null) return <MyTicketsSkeleton />;
    return <MyTicketsEmpty kind={hasPastTickets ? "noUpcoming" : "none"} />;
  }
  const { isSearching, matches } = searchCards(view.cards, searchTerm);
  return (
    <div className="flex flex-col gap-lg">
      {isSearching && <SearchResult term={searchTerm} count={matches.length} onClear={onClearSearch} />}
      {matches.length > 0 && <UpcomingTicketSections cards={matches} now={view.now} />}
    </div>
  );
}

/** Search covers the pages loaded so far; "Xem thêm" stays below to reach older tickets. */
export function PastTicketsPanel({ view, searchTerm, onClearSearch }: { view: PastTicketsView } & SearchProps) {
  const t = useTranslations("MyTickets");

  if (view.kind === "loading") return <MyTicketsSkeleton />;
  if (view.kind === "error") {
    if (view.isOffline) return <OfflineMessage message={t("error.pastOffline")} onRetry={view.retry} />;
    return <InlineError message={t("error.past")} action={<RetryButton onRetry={view.retry} />} />;
  }
  if (view.cards.length === 0) return <MyTicketsEmpty kind="noPast" />;
  const { isSearching, matches } = searchCards(view.cards, searchTerm);

  return (
    <div className="flex flex-col gap-xl">
      {isSearching && <SearchResult term={searchTerm} count={matches.length} onClear={onClearSearch} />}
      {matches.length > 0 && <PastTicketSection cards={matches} now={view.now} />}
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
