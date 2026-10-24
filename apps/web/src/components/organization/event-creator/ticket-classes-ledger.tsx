"use client";

import { Fragment } from "react";
import { useLocale } from "next-intl";
import { Button } from "@/components/ui/button";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import type { DraftTicketClass, DraftZone, TicketingIssue } from "@/lib/organization/event-ticketing";
import { TicketClassEditor } from "./ticket-class-editor";
import { useTicketingCopy } from "./ticketing-copy";

/** Ledger columns remain comparable on desktop and stack into labelled records on phones. */
export function TicketClassesLedger({ classes, zones, issues, expandedId, onExpand, onChange, onDelete }: { classes: DraftTicketClass[]; zones: DraftZone[]; issues: TicketingIssue[]; expandedId: string | null; onExpand: (id: string | null) => void; onChange: (index: number, patch: Partial<DraftTicketClass>) => void; onDelete: (id: string) => void }) {
  const t = useTicketingCopy();
  const locale = useLocale() as "vi" | "en";
  const { formatMoney, formatCount, formatTableDateTime } = useOrgFormatters();
  const cell = "flex min-w-0 justify-between gap-md py-sm text-body-sm md:table-cell md:px-sm md:py-md md:align-top md:text-table-cell";
  const labels = [t.name, t.type, t.applicable, t.price, t.quantity, t.maxOrder, t.sale, t.edit];
  const activeIndex = classes.findIndex((item) => item.id === expandedId);
  const active = classes[activeIndex];
  return <div className="flex min-w-0 flex-col gap-lg"><div className="min-w-0 md:overflow-x-auto"><table className="block w-full border-collapse md:table md:min-w-[960px]">
    <caption className="sr-only">{t.tiers} · {t.tiersHint}</caption>
    <thead className="hidden md:table-header-group"><tr>{labels.map((label, index) => <th key={index} scope="col" className={`sticky top-0 z-10 border-b border-border bg-surface px-sm py-md text-label-md whitespace-nowrap text-ink-muted ${index === 0 ? "left-0 z-20" : ""} ${index >= 3 && index <= 5 ? "text-right" : "text-left"}`}>{label}</th>)}</tr></thead>
    <tbody className="block md:table-row-group">{classes.map((item, index) => {
      const expanded = expandedId === item.id;
      const invalid = issues.some((issue) => issue.field.startsWith(`ticketClasses.${index}.`));
      return <Fragment key={item.id}><tr className="block border-b border-border py-lg md:table-row md:py-0">
        <th scope="row" className="block min-w-0 bg-surface py-sm text-left text-label-md md:sticky md:left-0 md:z-10 md:table-cell md:max-w-[160px] md:px-sm md:py-md md:align-top"><span className="break-words">{item.name[locale] || t.untitled}</span>{item.name[locale === "vi" ? "en" : "vi"] && <span lang={locale === "vi" ? "en" : "vi"} className="mt-xs block break-words text-body-sm text-ink-subtle">{item.name[locale === "vi" ? "en" : "vi"]}</span>}{invalid && <span className="mt-xs block text-body-sm text-danger">{t.incomplete}</span>}</th>
        <td className={cell}><span className="text-ink-subtle md:hidden">{t.type}</span><span>{item.seatType === "NUMBERED" ? t.seated : t.ga}</span></td>
        <td className={cell}><span className="text-ink-subtle md:hidden">{t.applicable}</span><span className="flex min-w-0 flex-col items-end gap-xs md:items-start">{item.zones.length === 0 ? t.notSet : zones.filter((zone) => item.zones.includes(zone.id)).map((zone) => <span key={zone.id} className="flex min-w-0 items-center gap-xs"><span aria-hidden className="size-md shrink-0 rounded-sm" style={{ backgroundColor: zone.color }} /><span className="break-words">{zone.name}</span></span>)}</span></td>
        <td className={`${cell} tabular-nums md:text-right`}><span className="text-ink-subtle md:hidden">{t.price}</span><span className="whitespace-nowrap">{item.price === null ? t.notSet : formatMoney(item.price)}</span></td>
        <td className={`${cell} tabular-nums md:text-right`}><span className="text-ink-subtle md:hidden">{t.quantity}</span><span>{item.totalQuantity === null ? t.notSet : formatCount(item.totalQuantity)}</span></td>
        <td className={`${cell} tabular-nums md:text-right`}><span className="text-ink-subtle md:hidden">{t.maxOrder}</span><span>{item.maxPerOrder ?? t.notSet}</span></td>
        <td className={cell}><span className="text-ink-subtle md:hidden">{t.sale}</span><span className="text-right tabular-nums md:text-left">{item.saleStartAt ? formatTableDateTime(item.saleStartAt) : t.notSet}<br />{item.saleEndAt ? formatTableDateTime(item.saleEndAt) : t.notSet}</span></td>
        <td className={`${cell} flex-wrap justify-start md:min-w-[96px]`}><Button variant="tertiary" size="compact" aria-label={`${expanded ? t.close : t.edit} ${item.name[locale] || index + 1}`} aria-expanded={expanded} aria-controls={`ticket-class-${item.id}`} onClick={() => onExpand(expanded ? null : item.id)}>{expanded ? t.close : t.edit}</Button><Button variant="tertiary" size="compact" className="text-danger" onClick={() => onDelete(item.id)} aria-label={`${t.remove} ${item.name[locale] || index + 1}`}>{t.remove}</Button></td>
      </tr>
      {!expanded && item.offers.map((offer) => <tr key={offer.id} className="block border-b border-border md:table-row"><td colSpan={8} className="block py-md pl-lg text-body-sm md:table-cell"><span className="font-label-md">{t.offers}: {offer.price === null ? t.notSet : formatMoney(offer.price)}</span>{" · "}{offer.type === "QUANTITY" ? `${t.forFirst} ${offer.quantity === null ? "…" : formatCount(offer.quantity)} ${t.first}` : `${t.until} ${offer.endsAt ? formatTableDateTime(offer.endsAt) : "…"}`}</td></tr>)}
    </Fragment>; })}</tbody>
  </table></div>{active && <section id={`ticket-class-${active.id}`} className="min-w-0 border-b border-border" aria-label={`${t.edit} ${active.name[locale] || activeIndex + 1}`}><header className="flex flex-wrap items-center justify-between gap-sm"><h3 className="text-headline-sm">{active.name[locale] || t.untitled}</h3><Button variant="tertiary" size="compact" onClick={() => onExpand(null)}>{t.close}</Button></header><TicketClassEditor item={active} index={activeIndex} zones={zones} issues={issues} onChange={(patch) => onChange(activeIndex, patch)} /></section>}</div>;
}
