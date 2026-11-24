"use client";

import type { DraftTicketClass, DraftZone, TicketingIssue } from "@/lib/organization/event-ticketing";
import { CREATOR_INPUT, useContentLocale } from "./creator-fields";
import { TicketField, TicketNumberField } from "./ticketing-fields";
import { TicketOffersEditor } from "./ticket-offers-editor";
import { useTicketingCopy } from "./ticketing-copy";

/** Inline class form keeps pricing, allocation and their constraints together. */
/** `derivedQuantity`: the zones' capacity when no other class uses them; the total is then read only. */
export function TicketClassEditor({ item, index, zones, issues, derivedQuantity, onChange }: { item: DraftTicketClass; index: number; zones: DraftZone[]; issues: TicketingIssue[]; derivedQuantity: number | null; onChange: (patch: Partial<DraftTicketClass>) => void }) {
  const t = useTicketingCopy();
  const lang = useContentLocale();
  const path = `ticketClasses.${index}`;
  const id = (field: string) => `draft-${path}.${field}`;
  const error = (field: string) => { const issue = issues.find((issue) => issue.field === `${path}.${field}`); return issue ? t[issue.key] : undefined; };
  const nameError = item.name.vi.trim() || item.name.en.trim() ? error("name") : undefined;
  const availableZones = zones.filter((zone) => zone.type === (item.seatType === "NUMBERED" ? "SEATED" : "GA"));
  return <div className="flex min-w-0 flex-col gap-xl py-lg">
    <TicketField id={id("name")} label={t.name} error={nameError}><input id={id("name")} lang={lang} value={item.name[lang]} onChange={(event) => onChange({ name: { ...item.name, [lang]: event.target.value } })} aria-invalid={!!nameError || undefined} aria-describedby={nameError ? `${id("name")}-error` : undefined} className={CREATOR_INPUT} /></TicketField>
    <TicketField id={id("seatType")} label={t.type}><select id={id("seatType")} value={item.seatType} onChange={(event) => onChange({ seatType: event.target.value as DraftTicketClass["seatType"], zones: [] })} className={CREATOR_INPUT}><option value="NUMBERED">{t.seated}</option><option value="GA">{t.ga}</option></select></TicketField>
    <fieldset id={id("zones")} className="min-w-0"><legend className="mb-sm text-label-md">{t.applicable}</legend>{availableZones.length === 0 && <p className="text-body-sm text-ink-subtle">{t.noZone}</p>}<div className="flex flex-wrap gap-sm">{availableZones.map((zone) => <label key={zone.id} className="flex min-h-tap-min min-w-0 items-center gap-sm rounded-sm border border-border px-md py-sm text-body-sm"><input type="checkbox" checked={item.zones.includes(zone.id)} onChange={(event) => onChange({ zones: event.target.checked ? [...item.zones, zone.id] : item.zones.filter((entry) => entry !== zone.id) })} className="size-lg accent-ink" /><span className="size-lg shrink-0 rounded-sm" style={{ backgroundColor: zone.color }} aria-hidden /><span className="break-words">{zone.name}</span></label>)}</div>{item.zones.length > 0 && error("zones") && <p className="mt-sm text-body-sm text-danger">{error("zones")}</p>}{item.seatType === "GA" && <p className="mt-sm text-body-sm text-ink-subtle">{t.gaHint}</p>}</fieldset>
    <TicketNumberField id={id("price")} label={t.price} value={item.price} money error={error("price")} onChange={(price) => onChange({ price })} />
    {derivedQuantity !== null
      ? <div className="flex flex-col gap-xs"><span className="text-label-md">{t.quantity}</span><p className="text-body-md tabular-nums">{derivedQuantity.toLocaleString(lang === "vi" ? "vi-VN" : "en-US")}</p><p className="text-body-sm text-ink-subtle">{t.quantityFromZones}</p></div>
      : <TicketNumberField id={id("totalQuantity")} label={t.quantity} value={item.totalQuantity} error={error("totalQuantity")} hint={item.zones.length ? t.quantityShared : undefined} onChange={(totalQuantity) => onChange({ totalQuantity })} />}
    <TicketOffersEditor item={item} index={index} issues={issues} onChange={(offers) => onChange({ offers })} />
  </div>;
}
