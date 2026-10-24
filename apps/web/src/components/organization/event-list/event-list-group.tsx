"use client";

import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import type { OrgEventGroupKey } from "@/lib/organization/event-list";
import type { OrgEventListItem } from "@/types/organization";
import { EventLedgerRow } from "./event-ledger-row";

interface EventListGroupProps {
  groupKey: OrgEventGroupKey;
  events: OrgEventListItem[];
  now: Date;
  expandArchive: boolean;
}

/** Work groups stay open; finished and cancelled archives are collapsed until requested. */
export function EventListGroup({ groupKey, events, now, expandArchive }: EventListGroupProps) {
  const t = useTranslations("OrgEventList");
  const heading = <h2 className="flex items-baseline gap-sm text-headline-sm text-ink">
    {t(`groups.${groupKey}`)}<span className="text-body-sm tabular-nums text-ink-subtle">{events.length}</span>
  </h2>;
  const rows = <ul className="min-w-0">{events.map((event, index) =>
    <li key={`${event.id}-${index}`}><EventLedgerRow event={event} now={now} /></li>)}</ul>;
  if (groupKey === "completed" || groupKey === "cancelled") {
    return <details open={expandArchive ? true : undefined} className="group/archive min-w-0 bg-surface">
      <summary className="flex min-h-tap-min cursor-pointer list-none items-center justify-between gap-lg p-lg [&::-webkit-details-marker]:hidden">
        {heading}<ChevronDown aria-hidden size={20} strokeWidth={1.75} className="shrink-0 transition-transform duration-120 group-open/archive:rotate-180" />
      </summary>{rows}
    </details>;
  }
  return <section aria-label={t(`groups.${groupKey}`)} className="flex min-w-0 flex-col gap-md">
    {heading}{rows}
  </section>;
}
