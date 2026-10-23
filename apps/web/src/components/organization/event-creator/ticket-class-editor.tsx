"use client";

import type { DraftTicketClass, DraftZone, TicketingIssue } from "@/lib/organization/event-ticketing";
import { CREATOR_INPUT } from "./creator-fields";
import { TicketDateField, TicketField, TicketNumberField } from "./ticketing-fields";
import { TicketOffersEditor } from "./ticket-offers-editor";
import { useTicketingCopy } from "./ticketing-copy";

/** Inline class form keeps pricing, allocation and their constraints together. */
export function TicketClassEditor({ item, index, zones, issues, onChange }: { item: DraftTicketClass; index: number; zones: DraftZone[]; issues: TicketingIssue[]; onChange: (patch: Partial<DraftTicketClass>) => void }) {
  const t = useTicketingCopy();
  const path = `ticketClasses.${index}`;
  const id = (field: string) => `draft-${path}.${field}`;
  const error = (field: string) => { const issue = issues.find((issue) => issue.field === `${path}.${field}`); return issue ? t[issue.key] : undefined; };
  const availableZones = zones.filter((zone) => zone.type === (item.seatType === "NUMBERED" ? "SEATED" : "GA"));
  return <div className="flex min-w-0 flex-col gap-xl py-lg">
    <div className="grid min-w-0 gap-lg sm:grid-cols-2">{(["vi", "en"] as const).map((lang) => <TicketField key={lang} id={id(`name.${lang}`)} label={`${t.name} · ${t[lang]}`} error={error(`name.${lang}`)}><input id={id(`name.${lang}`)} lang={lang} value={item.name[lang]} onChange={(event) => onChange({ name: { ...item.name, [lang]: event.target.value } })} aria-invalid={!!error(`name.${lang}`) || undefined} aria-describedby={error(`name.${lang}`) ? `${id(`name.${lang}`)}-error` : undefined} className={CREATOR_INPUT} /></TicketField>)}</div>
    <TicketField id={id("seatType")} label={t.type}><select id={id("seatType")} value={item.seatType} onChange={(event) => onChange({ seatType: event.target.value as DraftTicketClass["seatType"], zones: [] })} className={CREATOR_INPUT}><option value="NUMBERED">{t.seated}</option><option value="GA">{t.ga}</option></select></TicketField>
    <fieldset id={id("zones")} className="min-w-0"><legend className="mb-sm text-label-md">{t.applicable}</legend>{availableZones.length === 0 && <p className="text-body-sm text-ink-subtle">{t.noZone}</p>}<div className="flex flex-wrap gap-sm">{availableZones.map((zone) => <label key={zone.id} className="flex min-h-tap-min min-w-0 items-center gap-sm rounded-sm border border-border px-md py-sm text-body-sm"><input type="checkbox" checked={item.zones.includes(zone.id)} onChange={(event) => onChange({ zones: event.target.checked ? [...item.zones, zone.id] : item.zones.filter((entry) => entry !== zone.id) })} className="size-lg accent-ink" /><span className="size-lg shrink-0 rounded-sm" style={{ backgroundColor: zone.color }} aria-hidden /><span className="break-words">{zone.name}</span></label>)}</div>{error("zones") && <p className="mt-sm text-body-sm text-danger">{error("zones")}</p>}{item.seatType === "GA" && <p className="mt-sm text-body-sm text-ink-subtle">{t.gaHint}</p>}</fieldset>
    <TicketNumberField id={id("price")} label={t.price} value={item.price} money error={error("price")} onChange={(price) => onChange({ price })} />
    <div className="grid min-w-0 gap-lg sm:grid-cols-2"><TicketNumberField id={id("totalQuantity")} label={t.quantity} value={item.totalQuantity} error={error("totalQuantity")} onChange={(totalQuantity) => onChange({ totalQuantity })} /><TicketNumberField id={id("maxPerOrder")} label={t.maxOrder} value={item.maxPerOrder} error={error("maxPerOrder")} onChange={(maxPerOrder) => onChange({ maxPerOrder })} /></div>
    <fieldset className="min-w-0"><legend className="mb-sm text-label-md">{t.sale}</legend><p className="mb-md text-body-sm text-ink-subtle">{t.timezone}</p><div className="grid min-w-0 gap-lg sm:grid-cols-2"><TicketDateField id={id("saleStartAt")} label={t.start} value={item.saleStartAt} onChange={(saleStartAt) => onChange({ saleStartAt })} /><TicketDateField id={id("saleEndAt")} label={t.end} value={item.saleEndAt} error={error("saleEndAt")} onChange={(saleEndAt) => onChange({ saleEndAt })} /></div></fieldset>
    <TicketOffersEditor item={item} index={index} issues={issues} onChange={(offers) => onChange({ offers })} />
  </div>;
}
