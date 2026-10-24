"use client";

import { useLocale } from "next-intl";
import { InlineError } from "@/components/feedback/inline-error";
import { Button } from "@/components/ui/button";
import { useOrgEventOverview } from "@/hooks/use-org-event-overview";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { overviewRatio, overviewTicketRows } from "@/lib/organization/event-overview";
import { cn } from "@/lib/cn";
import { useProfileEvent } from "../event-profile/event-profile-context";
import { SkeletonBlock } from "../ui/skeleton-block";
import { OverviewActions, OverviewFees } from "./overview-actions";
import { OverviewChart } from "./overview-chart";
import { useOverviewCopy } from "./overview-copy";
import { OverviewLiveCheckin } from "./overview-live-checkin";
import { OverviewSessions } from "./overview-sessions";
import { OverviewTicketTable } from "./overview-ticket-table";

/** Event overview composes sales read models with operational actions and current check-in sessions. */
export function EventOverviewScreen() {
  const event = useProfileEvent();
  const c = useOverviewCopy();
  const f = useOrgFormatters();
  const locale = useLocale();
  const query = useOrgEventOverview(event.id);
  const report = query.data;
  if (!report && query.isPending) return <section role="status" aria-label={c.loading} className="flex flex-col gap-2xl">
    <span className="sr-only">
      {c.loading}
    </span>
    <SkeletonBlock className="h-4xl w-full" />
    <SkeletonBlock className="h-[320px] w-full" />
  </section>;
  const retry = <Button variant="secondary" size="compact" onClick={() => void query.refetch()} disabled={query.isFetching}>
    {c.retry}
  </Button>;
  if (!report) return <InlineError message={c.error} action={retry} />;
  const rows = overviewTicketRows(report, "all", locale);
  const totals = rows.reduce((sum, row) => ({
    sold: sum.sold + row.sold,
    issued: sum.issued + row.total,
    gross: sum.gross + row.gross,
    refunded: sum.refunded + row.refunded
  }), {
    sold: 0,
    issued: 0,
    gross: 0,
    refunded: 0
  });
  const now = Date.parse(report.server_time);
  const opened = report.sessions.some((session) => session.status !== "CANCELLED" && now >= Date.parse(session.checkin_opens_at));
  const live = report.sessions.filter((session) => session.status === "SCHEDULED" && now >= Date.parse(session.checkin_opens_at) && now <= Date.parse(session.checkin_closes_at));
  const checkedIn = report.sessions.reduce((sum, row) => sum + row.checked_in_tickets, 0);
  const issued = report.sessions.reduce((sum, row) => sum + row.total_tickets, 0);
  const stats = [
    {
      label: c.sold,
      value: f.formatQuantityOf(totals.sold, totals.issued, c.tickets)
    },
    {
      label: c.gross,
      value: f.formatMoney(totals.gross)
    },
    {
      label: c.refunded,
      value: `${f.formatCount(totals.refunded)} ${c.tickets}`
    },
    ...(opened ? [{
      label: c.checkinRate,
      value: f.formatRate(overviewRatio(checkedIn, issued))
    }] : [])
  ];
  return <div className="flex flex-col gap-2xl">
    <h2 className="sr-only">
      {c.title}
    </h2>
    {query.isError && <InlineError message={c.refreshError} action={retry} />}
    {live.map((session) => <OverviewLiveCheckin key={session.id} eventId={event.id} session={session} />)}
    <div className="grid min-w-0 grid-cols-1 items-start gap-2xl lg:grid-cols-12">
      <div className="contents lg:col-span-4 lg:col-start-9 lg:row-start-2 lg:row-span-3 lg:flex lg:min-w-0 lg:flex-col lg:gap-2xl">
        <div className={cn("min-w-0 lg:block", event.state === "DRAFT" || event.state === "REJECTED" || event.state === "SALE_PAUSED" || event.changeRequest?.status === "REJECTED" ? "order-first lg:order-none" : "hidden")}>
          <OverviewActions event={event} />
        </div>
        {event.feeRateBp !== null && event.feeLockedAt && <div className="order-last min-w-0 lg:order-none"><OverviewFees event={event} /></div>}
      </div>
      <section aria-label={c.title} className="min-w-0 lg:col-span-12 lg:row-start-1">
        <dl className={cn("grid grid-cols-2 divide-border bg-surface", stats.length === 4 ? "md:grid-cols-4" : "md:grid-cols-3")}>
          {stats.map((stat) => <div key={stat.label} className="min-w-0 border-b border-border p-md md:border-r md:border-b-0 md:p-lg">
            <dt className="text-body-sm text-ink-muted">
              {stat.label}
            </dt>
            <dd className="mt-sm text-price-md tabular-nums lg:text-figure-md xl:text-figure-lg">
              {stat.value}
            </dd>
          </div>)}
        </dl>
        <p className="mt-md text-body-sm text-ink-subtle">
          {c.updated}{" "}
          <time dateTime={report.updated_at}>
            {f.formatTime(report.updated_at)}
          </time> ·{" "}
          {c.timezone}
        </p>
      </section>
      <div className="min-w-0 lg:col-span-8">
        <OverviewTicketTable report={report} />
      </div>
      <div className="min-w-0 lg:col-span-8">
        <OverviewChart report={report} />
      </div>
      <div className="min-w-0 lg:col-span-8">
        <OverviewSessions report={report} />
      </div>

    </div>
  </div>;
}
