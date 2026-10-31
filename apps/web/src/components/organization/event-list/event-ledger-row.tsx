"use client";

import { useTranslations } from "next-intl";
import { DateStub } from "@/components/events/date-stub";
import { EventPoster } from "@/components/events/event-poster";
import { orgEventPath } from "@/config/org-routes";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { Link } from "@/i18n/navigation";
import { countActiveSessions, EVENT_STATE_TONE, pickStubSession } from "@/lib/organization/event-state";
import type { OrgEventListItem } from "@/types/organization";
import { useOrgWorkspace } from "../org-workspace-context";
import { StatusTag } from "../ui/status-tag";

/** Entire row opens the overview; no nested buttons or hidden action menus. */
export function EventLedgerRow({ event, now }: { event: OrgEventListItem; now: Date }) {
  const t = useTranslations("OrgEventList");
  const stateText = useTranslations("EventProfile.state");
  const { can, membership } = useOrgWorkspace();
  const { describeDate, formatMoney, formatQuantityOf } = useOrgFormatters();
  const session = pickStubSession(event, now);
  const sessionCount = countActiveSessions(event);
  const progress = event.ticketsSold !== null && event.ticketsIssued ? Math.min(event.ticketsSold / event.ticketsIssued * 100, 100) : 0;
  const showGross = membership.role === "ORG_MANAGER" || membership.role === "EVENT_MANAGER";
  const nextAction = event.nextAction && (
    !event.nextAction.code.startsWith("SETTLEMENT") || can("viewFinance")
  ) ? event.nextAction : null;

  return (
    <Link href={orgEventPath(event.id)} aria-label={t("openEvent", { name: event.name })}
      className="group grid min-w-0 grid-cols-[96px_minmax(0,1fr)] items-start gap-lg border-b border-border bg-surface p-lg transition-colors duration-120 hover:bg-neutral md:grid-cols-[64px_160px_minmax(0,1fr)] xl:grid-cols-[64px_160px_minmax(0,1fr)_176px_192px]">
      <div className="col-start-1 row-start-1 flex justify-center md:row-span-2 md:block xl:row-span-1">
        {session ? <DateStub date={describeDate(session.startsAt)} extraSessionCount={Math.max(sessionCount - 1, 0)} />
          : <p className="text-center text-label-sm text-ink-subtle">{t("dateMissing")}</p>}
      </div>
      <EventPoster bannerUrl={event.bannerUrl ?? ""} categoryName={event.categoryName}
        sizes="(min-width: 768px) 160px, 96px"
        className="col-start-1 row-start-2 w-[96px] md:col-start-2 md:row-span-2 md:row-start-1 md:w-[160px] xl:row-span-1" />
      <div className="col-start-2 row-span-2 row-start-1 flex min-w-0 flex-col items-start gap-sm md:col-start-3 md:row-span-1">
        <h3 className="line-clamp-2 text-headline-sm break-words text-ink group-hover:underline" title={event.name}>{event.name}</h3>
        <div className="flex flex-wrap gap-sm">
          <StatusTag tone={EVENT_STATE_TONE[event.state]}>{stateText(event.state)}</StatusTag>
          {can("viewFinance") && event.settlementStatus === "ON_HOLD" &&
            <StatusTag tone="attention">{t("settlementHeld")}</StatusTag>}
        </div>
        <p className="text-body-sm break-words text-ink-subtle">{event.venueName} · {event.cityName}</p>
        {nextAction && <p className="text-body-sm text-ink-muted">{t(`next.${nextAction.code}`, { count: nextAction.count ?? 0 })}</p>}
      </div>
      <div className="col-span-2 col-start-1 row-start-3 flex min-w-0 flex-wrap gap-lg md:col-span-1 md:col-start-3 md:row-start-2 xl:contents">
        <div className="flex min-w-0 flex-1 flex-col gap-sm xl:pt-xs xl:text-right">
          <p className="text-label-sm text-ink-subtle">{t("ticketsSold")}</p>
          {event.ticketsSold === null || event.ticketsIssued === null
            ? <p className="text-table-cell whitespace-nowrap text-ink">{t("notAvailable")}</p>
            : <><p className="text-table-cell whitespace-nowrap text-ink">{formatQuantityOf(event.ticketsSold, event.ticketsIssued, t("tickets"))}</p>
          <div role="meter" aria-label={t("ticketsSold")} aria-valuemin={0} aria-valuemax={Math.max(event.ticketsIssued, 1)}
            aria-valuenow={event.ticketsSold} aria-valuetext={formatQuantityOf(event.ticketsSold, event.ticketsIssued, t("tickets"))}
            className="h-[6px] w-full rounded-full bg-border">
            <div className="h-full rounded-full bg-ink" style={{ width: `${progress}%` }} />
          </div></>}
        </div>
        {showGross && <div className="flex min-w-0 flex-col gap-sm xl:pt-xs xl:text-right">
          <p className="text-label-sm text-ink-subtle">{t("grossRevenue")}</p>
          <p className="text-table-cell whitespace-nowrap text-ink">{event.grossAmount === null ? t("notAvailable") : formatMoney(event.grossAmount)}</p>
        </div>}
      </div>
    </Link>
  );
}
