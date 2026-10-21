"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Tab, TabList, TabPanel, Tabs, type Key } from "react-aria-components";
import { Container } from "@/components/layout/container";
import { MY_TICKETS_TAB_PARAM } from "@/config/routes";
import { usePastTickets, useUpcomingTickets } from "@/hooks/use-my-tickets";
import { OfflineWalletNotice } from "./offline-wallet-notice";
import { PastTicketsPanel, UpcomingTicketsPanel } from "./ticket-panels";
import { TicketSearchField } from "./ticket-search-field";

type TicketTab = "upcoming" | "past";

const TAB_CLASS =
  "-mb-px flex min-h-tap-min cursor-pointer items-center border-b-2 border-transparent px-lg text-label-md text-ink-muted transition-colors duration-120 ease-out hover:text-ink data-[selected]:border-ink data-[selected]:text-ink";

/**
 * "Vé của tôi" (TASK 11, FR26): two tabs, upcoming and past. Upcoming tickets are saved on the
 * device for offline use and shown from there when the network is gone, with a line saying so.
 * The tab lives in the URL (`?tab=past`) so a reload or a shared link reopens it. Reads the URL,
 * so it renders inside a `<Suspense>` boundary. One search, by ticket code or event name, narrows
 * both tabs.
 */
export function MyTicketsScreen() {
  const t = useTranslations("MyTickets");
  const searchParams = useSearchParams();
  const tab: TicketTab = searchParams.get(MY_TICKETS_TAB_PARAM) === "past" ? "past" : "upcoming";
  const [searchTerm, setSearchTerm] = useState("");
  const clearSearch = () => setSearchTerm("");

  const upcoming = useUpcomingTickets();
  const upcomingView = upcoming.view;
  // Past tickets are read when their tab opens, or to word the empty state of an account
  // without upcoming tickets.
  const isUpcomingEmpty = upcomingView.kind === "ready" && upcomingView.cards.length === 0;
  const past = usePastTickets(tab === "past" || isUpcomingEmpty);
  // When the past list cannot be read, the empty state keeps the wording that is true either way.
  const hasPastTickets = past.kind === "ready" ? past.cards.length > 0 : past.kind === "error" ? true : null;

  // The native history API updates `useSearchParams` without asking the server for the page, so
  // switching tabs also works offline.
  const selectTab = (key: Key) => {
    const url = new URL(window.location.href);
    if (key === "past") url.searchParams.set(MY_TICKETS_TAB_PARAM, "past");
    else url.searchParams.delete(MY_TICKETS_TAB_PARAM);
    window.history.replaceState(null, "", url);
  };

  return (
    <Container className="flex flex-col gap-xl py-xl md:py-2xl">
      {/* The live region stays mounted while empty, so its lines carry their own top margin. */}
      <div>
        <h1 className="text-headline-lg text-ink">{t("heading")}</h1>
        <OfflineWalletNotice
          isOnline={upcoming.isOnline}
          savedAt={upcomingView.kind === "ready" ? upcomingView.savedAt : null}
        />
        {upcoming.isWalletUnavailable && (
          <p className="mt-md text-body-sm text-ink-muted">{t("offline.walletUnavailable")}</p>
        )}
      </div>
      <TicketSearchField value={searchTerm} onChange={setSearchTerm} />
      <Tabs selectedKey={tab} onSelectionChange={selectTab} className="flex flex-col gap-xl">
        <TabList aria-label={t("tabs.label")} className="flex border-b border-border">
          <Tab id="upcoming" className={TAB_CLASS}>
            {t("tabs.upcoming")}
          </Tab>
          <Tab id="past" className={TAB_CLASS}>
            {t("tabs.past")}
          </Tab>
        </TabList>
        <TabPanel id="upcoming" className="lg:w-3/4">
          <UpcomingTicketsPanel
            view={upcomingView}
            hasPastTickets={hasPastTickets}
            searchTerm={searchTerm}
            onClearSearch={clearSearch}
          />
        </TabPanel>
        <TabPanel id="past" className="lg:w-3/4">
          <PastTicketsPanel view={past} searchTerm={searchTerm} onClearSearch={clearSearch} />
        </TabPanel>
      </Tabs>
    </Container>
  );
}
