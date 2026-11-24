"use client";

import { localized } from "@/lib/i18n/localized-text";
import { Pencil, Trash2 } from "lucide-react";
import { IconButton } from "../ui/icon-button";
import { useLocale } from "next-intl";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { zoneDerivedQuantity, type DraftTicketClass, type DraftZone, type TicketingIssue } from "@/lib/organization/event-ticketing";
import { EditorDialog } from "./editor-dialog";
import { TicketClassEditor } from "./ticket-class-editor";
import { useTicketingCopy } from "./ticketing-copy";

/** Summary ledger of the basics only; zones, sale period and special prices are viewed and edited in the class popup. */
export function TicketClassesLedger({ classes, zones, issues, expandedId, onExpand, onChange, onDelete }: { classes: DraftTicketClass[]; zones: DraftZone[]; issues: TicketingIssue[]; expandedId: string | null; onExpand: (id: string | null) => void; onChange: (index: number, patch: Partial<DraftTicketClass>) => void; onDelete: (id: string) => void }) {
  const t = useTicketingCopy();
  const locale = useLocale() as "vi" | "en";
  const { formatMoney, formatCount } = useOrgFormatters();
  // Rows are vertically centred so the two-line name, the stacked special prices (price only; conditions are in the popup) and the icon buttons line up.
  const cell = "flex min-w-0 justify-between gap-md py-sm text-body-sm md:table-cell md:px-sm md:py-md md:align-middle md:text-table-cell";
  const labels = [t.name, t.type, t.price, t.offers, t.quantity, t.actions];
  const numeric = (index: number) => index >= 2;
  const activeIndex = classes.findIndex((item) => item.id === expandedId);
  const active = classes[activeIndex];
  return <div className="flex min-w-0 flex-col gap-lg"><div className="min-w-0 md:overflow-x-auto"><table className="block w-full border-collapse md:table">
    <caption className="sr-only">{t.tiers} · {t.tiersHint}</caption>
    <thead className="hidden md:table-header-group"><tr>{labels.map((label, index) => <th key={index} scope="col" className={`sticky top-0 z-10 border-b border-border bg-surface px-sm py-md text-label-md whitespace-nowrap text-ink-muted ${index === 0 ? "left-0 z-20" : ""} ${numeric(index) ? "text-right" : "text-left"}`}>{label}</th>)}</tr></thead>
    <tbody className="block md:table-row-group">{classes.map((item, index) => {
      const invalid = issues.some((issue) => issue.field.startsWith(`ticketClasses.${index}.`));
      const name = localized(item.name, locale) || index + 1;
      return <tr key={item.id} className="block border-b border-border py-lg md:table-row md:py-0">
        <th scope="row" className="block min-w-0 bg-surface py-sm text-left text-label-md md:sticky md:left-0 md:z-10 md:table-cell md:max-w-[200px] md:px-sm md:py-md md:align-middle"><span className="break-words">{localized(item.name, locale) || t.untitled}</span>{invalid && <span className="mt-xs block text-body-sm font-normal text-danger">{t.incomplete}</span>}</th>
        <td className={cell}><span className="text-ink-subtle md:hidden">{t.type}</span><span>{item.seatType === "NUMBERED" ? t.seated : t.ga}</span></td>
        <td className={`${cell} tabular-nums md:text-right`}><span className="text-ink-subtle md:hidden">{t.price}</span><span className="whitespace-nowrap">{item.price === null ? t.notSet : formatMoney(item.price)}</span></td>
        <td className={`${cell} tabular-nums md:text-right`}><span className="text-ink-subtle md:hidden">{t.offers}</span>{item.offers.length === 0 ? <span className="text-ink-subtle">—</span> : <ul className="flex flex-col items-end gap-xs">{item.offers.map((offer) => <li key={offer.id} className="whitespace-nowrap">{offer.price === null ? t.notSet : formatMoney(offer.price)}</li>)}</ul>}</td>
        <td className={`${cell} tabular-nums md:text-right`}><span className="text-ink-subtle md:hidden">{t.quantity}</span><span>{item.totalQuantity === null ? t.notSet : formatCount(item.totalQuantity)}</span></td>
        <td className={`${cell} md:w-px`}><span className="text-ink-subtle md:hidden">{t.actions}</span><span className="flex justify-end"><IconButton icon={Pencil} label={`${t.edit} ${name}`} onClick={() => onExpand(item.id)} /><IconButton icon={Trash2} tone="danger" label={`${t.remove} ${name}`} onClick={() => onDelete(item.id)} /></span></td>
      </tr>;
    })}</tbody>
  </table></div><EditorDialog isOpen={Boolean(active)} onClose={() => onExpand(null)} title={active ? localized(active.name, locale) || t.untitled : ""} closeLabel={t.close} doneLabel={t.done}>{active && <TicketClassEditor item={active} index={activeIndex} zones={zones} issues={issues} derivedQuantity={zoneDerivedQuantity({ templateId: null, zones, ticketClasses: classes }, active)} onChange={(patch) => onChange(activeIndex, patch)} />}</EditorDialog></div>;
}
