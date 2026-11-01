"use client";

import { useLocale } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { overviewChart } from "@/lib/organization/event-overview";
import type { OrgEventOverviewDto, OverviewDay } from "@/types/org-event-overview";
import { ORG_BELOW_EVENT_TABS_TOP_CLASS } from "../org-layout";
import { DataTable, type DataTableColumn } from "../ui/data-table";
import { useOverviewCopy } from "./overview-copy";

const SERIES = [
  "bg-data-1",
  "bg-data-2",
  "bg-data-3",
  "bg-data-4"
];

/** Accessible stacked daily sales, with zero days, keyboard details and an equivalent ledger view. */
export function OverviewChart({ report }: { report: OrgEventOverviewDto }) {
  const c = useOverviewCopy();
  const locale = useLocale();
  const f = useOrgFormatters();
  const [isTable, setIsTable] = useState(false);
  const [metric, setMetric] = useState<"sold" | "gross">("sold");
  const [activeDay, setActiveDay] = useState<string | null>(null);
  const { groups, days } = overviewChart(report, locale, c.other);
  const max = Math.max(1, ...days.map((day) => day[metric]));
  const selected = days.find((day) => day.date === activeDay);
  const formatDay = (date: string) => f.describeDate(`${date}T00:00:00Z`).shortDate;
  const formatAxisDay = (date: string) => new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "vi-VN", { day: "2-digit", month: "2-digit", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(`${date}T00:00:00Z`));
  const formatAxisValue = (value: number) => metric === "sold" ? f.formatCount(value) : `${new Intl.NumberFormat(locale === "en" ? "en-GB" : "vi-VN", { notation: "compact", maximumFractionDigits: 1 }).format(value)} ₫`;
  const columns: DataTableColumn<OverviewDay>[] = [
    {
      id: "date",
      header: c.date,
      cell: (day) => formatDay(day.date)
    },

    ...groups.map((group, index) => ({
      id: `group-${index}`,
      header: `${group.label} (${metric === "sold" ? c.tickets : "₫"})`,
      align: "end" as const,
      cell: (day: OverviewDay) => metric === "sold" ? f.formatCount(day.values[index].sold) : f.formatMoney(day.values[index].gross),
      total: metric === "sold" ? f.formatCount(days.reduce((sum, day) => sum + day.values[index].sold, 0)) : f.formatMoney(days.reduce((sum, day) => sum + day.values[index].gross, 0))
    })),
    {
      id: "sold",
      header: c.sold,
      align: "end",
      cell: (day) => f.formatCount(day.sold),
      total: f.formatCount(days.reduce((sum, day) => sum + day.sold, 0))
    },
    {
      id: "gross",
      header: c.gross,
      align: "end",
      cell: (day) => f.formatMoney(day.gross),
      total: f.formatMoney(days.reduce((sum, day) => sum + day.gross, 0))
    },
  ];
  const hasSales = days.some((day) => day.sold > 0);
  return <section aria-labelledby="overview-chart-heading" className="min-w-0 bg-surface">
    <div className="flex flex-wrap items-center justify-between gap-md p-lg md:p-xl">
      <h2 id="overview-chart-heading" className="text-headline-sm">
        {c.chart}
      </h2>
      {hasSales && <Button variant="tertiary" size="compact" aria-pressed={isTable} onClick={() => setIsTable(!isTable)}>
        {isTable ? c.chartView : c.tableView}
      </Button>}
    </div>
    {!hasSales ? <p className="px-lg pb-xl text-body-sm text-ink-muted md:px-xl">
      {c.empty}{report.sales_open_at && ` ${f.formatTableDateTime(report.sales_open_at)}`}.
    </p> : isTable ? <div className="overflow-x-auto"><DataTable caption={c.detail} columns={columns} rows={days} getRowKey={(day) => day.date} totalLabel={c.total} stickyTopClassName={ORG_BELOW_EVENT_TABS_TOP_CLASS} phoneLayout={{ type: "scroll" }} /></div> : <>
      <div className="flex flex-wrap items-end justify-between gap-lg px-lg md:px-xl">
        <ul aria-label={c.ticketClasses} className="flex flex-wrap gap-x-lg gap-y-sm text-body-sm">
          {groups.map((group, index) => <li key={group.label} className="flex items-center gap-sm">
            <span aria-hidden className={`h-md w-md ${SERIES[index]}`} />
            {group.label}
          </li>)}
        </ul>
        <div className="flex flex-col gap-xs">
          <label htmlFor="overview-chart-metric" className="text-label-md">
            {c.metric}
          </label>
          <select id="overview-chart-metric" value={metric} onChange={(event) => setMetric(event.target.value as "sold" | "gross")} className="h-tap-min rounded-sm border border-border-strong bg-surface px-md text-body-sm">
            <option value="sold">
              {c.sold}
            </option>
            <option value="gross">
              {c.gross}
            </option>
          </select>
        </div>
      </div>
      {report.ticket_classes.length > 4 && <p className="mt-md px-lg text-body-sm text-ink-subtle md:px-xl">
        {c.grouping}
      </p>}
      <figure aria-label={c.chartDescription} className="relative mt-lg px-lg pb-lg md:px-xl">
        {selected && <div id="overview-chart-popover" role="tooltip" className="pointer-events-none absolute top-0 right-lg z-10 max-w-full rounded-sm border border-border-strong bg-surface p-md text-body-sm text-ink shadow-overlay">
          <p className="text-label-md">
            {formatDay(selected.date)}
          </p>
          <p>
            {c.sold}:{" "}
            {f.formatCount(selected.sold)}{" "}
            {c.tickets}
          </p>
          <p>
            {c.gross}:{" "}
            {f.formatMoney(selected.gross)}
          </p>
        </div>}
        <div className="flex gap-sm">
          <div aria-hidden className="flex h-[240px] w-4xl shrink-0 flex-col justify-between text-right text-label-sm text-ink-subtle tabular-nums">
            <span>{formatAxisValue(max)}</span>
            <span>{formatAxisValue(Math.round(max / 2))}</span>
            <span>0</span>
          </div>
          <div className="min-w-0 flex-1 overflow-x-auto">
            <div className="relative flex min-w-reading-max items-stretch border-b border-border-strong">
              <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 flex h-[240px] flex-col justify-between">
                <span className="border-t border-border" />
                <span className="border-t border-border" />
                <span className="border-t border-border" />
              </div>
              {days.map((day) => <button key={day.date} type="button" aria-label={`${day[metric] === 0 ? "0 " : ""}${formatAxisDay(day.date)}: ${formatDay(day.date)}, ${f.formatCount(day.sold)} ${c.tickets}, ${f.formatMoney(day.gross)}`} aria-describedby={activeDay === day.date ? "overview-chart-popover" : undefined} onMouseEnter={() => setActiveDay(day.date)} onMouseLeave={() => setActiveDay(null)} onFocus={() => setActiveDay(day.date)} onBlur={() => setActiveDay(null)} onClick={() => setActiveDay(day.date)} onKeyDown={(event) => { if (event.key === "Escape") setActiveDay(null); }} className="relative flex min-h-tap-min min-w-tap-min flex-1 flex-col justify-end px-xs hover:bg-neutral focus-visible:bg-neutral">
                <span aria-hidden className="flex h-[240px] w-full flex-col justify-end">
                  {[...day.values].reverse().map((value, reverseIndex) => <span key={reverseIndex} className={`block w-full ${SERIES[day.values.length - reverseIndex - 1]}`} style={{ height: `${value[metric] / max * 100}%` }} />)}
                  {day[metric] === 0 && <span className="text-body-sm text-ink-subtle">
                    0
                  </span>}
                </span>
                <span aria-hidden className="py-md text-label-sm text-ink-subtle tabular-nums">
                  {formatAxisDay(day.date)}
                </span>
              </button>)}
            </div>
          </div>
        </div>
        <figcaption className="mt-sm text-body-sm text-ink-subtle">
          {c.timezone}
        </figcaption>
      </figure>
    </>}
  </section>;
}
