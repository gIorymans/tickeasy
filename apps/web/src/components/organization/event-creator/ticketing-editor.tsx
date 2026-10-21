"use client";

import { useEffect, useRef } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useFormContext } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { orgEventEditorPath } from "@/config/org-routes";
import { useDraftTicketing } from "@/hooks/use-draft-ticketing";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { getTicketingIssues, ticketingSummary } from "@/lib/organization/event-ticketing";
import { ConfirmDestructiveDialog } from "../ui/confirm-destructive-dialog";
import { SkeletonBlock } from "../ui/skeleton-block";
import { CREATOR_INPUT } from "./creator-fields";
import { TicketField, TicketNumberField } from "./ticketing-fields";
import { SeatTemplatePreview } from "./seat-template-preview";
import { TicketClassesLedger } from "./ticket-classes-ledger";
import { useTicketingCopy } from "./ticketing-copy";

/** Creation step three: template selection, general admission zones, tickets, offers and totals. */
export function TicketingEditor({ values, save, focusField }: { values: EventDraftValues; save: () => Promise<boolean>; focusField?: string }) {
  const t = useTicketingCopy();
  const editor = useDraftTicketing();
  const router = useRouter();
  const search = useSearchParams();
  const { eventId } = useParams<{ eventId: string }>();
  const editorPath = orgEventEditorPath(eventId);
  const { getValues, setValue } = useFormContext<EventDraftValues>();
  const { formatCount, formatTableDateTime } = useOrgFormatters();
  const appliedReturn = useRef<string | null>(null);
  const { value } = editor;
  const setExpandedId = editor.setExpandedId;
  useEffect(() => {
    const match = /^ticketClasses\.(\d+)/.exec(focusField ?? "");
    if (match) setExpandedId(values.ticketing.ticketClasses[Number(match[1])]?.id ?? null);
  }, [focusField, values.ticketing.ticketClasses, setExpandedId]);
  const issues = getTicketingIssues(value, values.venue.maxCapacity, values.saleStartAt, values.saleEndAt);
  const summary = ticketingSummary(value);
  const exceeded = values.venue.maxCapacity !== null && (summary.capacity > values.venue.maxCapacity || summary.issued > values.venue.maxCapacity);
  const templates = editor.templates.data?.data ?? [];
  const setPendingTemplate = editor.setPendingTemplate;
  useEffect(() => {
    const selectedId = search.get("template");
    if (!selectedId || appliedReturn.current === selectedId) return;
    const selected = editor.templates.data?.data.find((template) => template.id === selectedId);
    if (!selected) return;
    appliedReturn.current = selectedId;
    const current = getValues("ticketing");
    if (current.zones.length) setPendingTemplate(selected.id);
    else setValue("ticketing", { ...current, templateId: selected.id, zones: structuredClone(selected.zones) }, { shouldDirty: true });
    router.replace(`${editorPath}?step=3`, { scroll: false });
  }, [search, editor.templates.data, getValues, setValue, router, setPendingTemplate, editorPath]);
  const updateZone = (index: number, patch: Partial<typeof value.zones[number]>) => editor.write({ ...value, zones: value.zones.map((zone, i) => i === index ? { ...zone, ...patch } : zone) });
  const createTemplate = async () => { if (await save()) router.push(`/org/seat-maps/new?returnTo=event-creator&eventId=${encodeURIComponent(eventId)}`); };
  const focusIssue = (field: string) => {
    const match = /^ticketClasses\.(\d+)/.exec(field);
    if (match) editor.setExpandedId(value.ticketClasses[Number(match[1])]?.id ?? null);
    requestAnimationFrame(() => { const target = document.getElementById(`draft-${field}`); target?.scrollIntoView({ block: "center" }); if (target?.matches("input,select")) target.focus(); else target?.querySelector<HTMLElement>("input,button,select")?.focus(); });
  };
  const issueSubject = (field: string) => {
    const parts = field.split(".");
    if (parts[0] === "capacity") return t.venueCapacity;
    if (parts[0] === "zones") return parts.length === 1 ? t.zones : `${t.zones} ${Number(parts[1]) + 1} · ${parts[2] === "name" ? t.zoneName : t.capacity}`;
    if (parts.length === 1) return t.tiers;
    const prefix = `${t.tiers} ${Number(parts[1]) + 1}`;
    const labels: Record<string, string> = { name: t.name, price: t.price, totalQuantity: t.quantity, maxPerOrder: t.maxOrder, zones: t.applicable, saleEndAt: t.sale, endsAt: t.offerEnd, quantity: t.firstTickets };
    if (parts[2] === "offers") return `${prefix} · ${t.offers} ${Number(parts[3]) + 1} · ${parts[4] === "price" ? t.offerPrice : labels[parts[4]]}`;
    return `${prefix} · ${labels[parts[2]]}${parts[2] === "name" ? ` · ${parts[3] === "vi" ? t.vi : t.en}` : ""}`;
  };
  return <div className="flex min-w-0 flex-col gap-2xl">
    <section className="flex min-w-0 flex-col gap-lg" aria-labelledby="seat-template-title">
      <header className="flex flex-col gap-sm"><h2 id="seat-template-title" className="text-headline-sm">{t.map}</h2><p className="text-body-sm text-ink-muted">{t.intro}</p></header>
      {editor.templates.isPending && <div role="status"><p className="mb-sm text-body-sm">{t.loading}</p><SkeletonBlock className="h-tap-min" /></div>}
      {editor.templates.isError && <div role="alert" className="flex flex-col items-start gap-md bg-danger-surface p-lg"><p className="text-body-sm">{t.loadError}</p><Button variant="secondary" size="compact" disabled={editor.templates.isFetching} onClick={() => void editor.templates.refetch()}>{t.retry}</Button></div>}
      {editor.templates.isSuccess && <><TicketField id="draft-templateId" label={t.template}><select id="draft-templateId" value={value.templateId ?? ""} onChange={(event) => editor.selectTemplate(event.target.value)} className={CREATOR_INPUT}><option value="">{t.noMap}</option>{templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}</select></TicketField>{templates.length === 0 && <p className="text-body-sm text-ink-subtle">{t.noTemplates}</p>}</>}
      <Button variant="tertiary" size="compact" className="self-start underline underline-offset-4" onClick={() => void createTemplate()}>{t.create}</Button>
      <SeatTemplatePreview zones={value.zones} seats={templates.find((template) => template.id === value.templateId)?.seats} />
      <p className="text-body-sm text-ink-subtle">{t.independent}</p>
      <div id="draft-zones" className="flex min-w-0 flex-col gap-lg">{value.zones.map((zone, index) => {
        if (zone.type !== "GA") return null;
        const used = value.ticketClasses.some((item) => item.zones.includes(zone.id));
        return <fieldset key={zone.id} className="flex min-w-0 flex-col gap-md border-t border-border pt-lg"><legend className="text-label-md">{t.ga} · {zone.name || index + 1}</legend><div className="grid min-w-0 gap-lg sm:grid-cols-2"><TicketField id={`draft-zones.${index}.name`} label={t.zoneName} error={!zone.name.trim() ? t.required : undefined}><input id={`draft-zones.${index}.name`} className={CREATOR_INPUT} value={zone.name} onChange={(event) => updateZone(index, { name: event.target.value })} /></TicketField><TicketNumberField id={`draft-zones.${index}.capacity`} label={t.capacity} value={zone.capacity} error={issues.some((issue) => issue.field === `zones.${index}.capacity`) ? t.integer : undefined} onChange={(capacity) => updateZone(index, { capacity })} /></div><Button variant="tertiary" size="compact" className="self-start text-danger" disabled={used} aria-describedby={used ? `zone-${zone.id}-in-use` : undefined} onClick={() => editor.write({ ...value, zones: value.zones.filter((entry) => entry.id !== zone.id) })}>{t.removeZone}</Button>{used && <p id={`zone-${zone.id}-in-use`} className="text-body-sm text-ink-subtle">{t.zoneInUse}</p>}</fieldset>;
      })}</div>
      <Button variant="secondary" size="compact" className="self-start" onClick={() => editor.write({ ...value, zones: [...value.zones, { id: crypto.randomUUID(), name: "", type: "GA", capacity: null, seatCount: 0, color: "var(--color-zone-preset-2)" }] })}>{t.addZone}</Button>
      <p className="text-body-sm text-ink-subtle">{t.gaHint}</p>
    </section>
    <section id="draft-ticketClasses" aria-labelledby="ticket-classes-title" className="flex min-w-0 flex-col gap-lg border-t border-border pt-xl">
      <header><h2 id="ticket-classes-title" className="text-headline-sm">{t.tiers}</h2><p className="mt-sm text-body-sm text-ink-subtle">{t.tiersHint}</p></header>
      <p className="text-body-sm text-ink-subtle">{values.saleStartAt && values.saleEndAt ? `${t.eventWindow}: ${formatTableDateTime(values.saleStartAt)} – ${formatTableDateTime(values.saleEndAt)}` : t.eventWindowMissing}</p>
      {value.ticketClasses.length === 0 ? <p className="border-y border-border py-xl text-body-sm text-ink-muted">{t.tierEmpty}</p> : <TicketClassesLedger classes={value.ticketClasses} zones={value.zones} issues={issues} expandedId={editor.expandedId} onExpand={editor.setExpandedId} onChange={editor.updateClass} onDelete={editor.setDeleteId} />}
      <Button variant="secondary" size="compact" className="self-start" onClick={editor.addClass}>{t.addTier}</Button>
    </section>
    <section id="draft-capacity" aria-labelledby="ticketing-summary-title" className="border-t-2 border-border-strong pt-xl"><h2 id="ticketing-summary-title" className="mb-lg text-headline-sm">{t.summary}</h2><dl className="divide-y divide-border text-body-sm">{[[t.zones, summary.zones], [t.totalSeats, summary.seats], [t.totalGa, summary.general], [t.totalIssued, summary.issued], [t.venueCapacity, values.venue.maxCapacity]].map(([label, amount]) => <div key={label} className="flex justify-between gap-lg py-md"><dt>{label}</dt><dd className="text-price-md tabular-nums">{typeof amount === "number" ? formatCount(amount) : "—"}</dd></div>)}</dl>{exceeded && <p role="alert" className="mt-lg bg-danger-surface p-lg text-body-sm text-danger">{t.exceeded}</p>}{values.venue.maxCapacity === null && <p className="mt-lg text-body-sm text-danger">{t.missingCapacity}</p>}</section>
    {issues.length > 0 && <section aria-labelledby="ticketing-issues-title"><h3 id="ticketing-issues-title" className="text-label-md">{t.errors}</h3><ul id="ticketing-issues" className="mt-sm list-disc pl-xl text-body-sm text-danger">{issues.map((issue, index) => <li key={`${issue.field}-${index}`}><button type="button" className="min-h-tap-min text-left underline underline-offset-4" onClick={() => focusIssue(issue.field)}>{issueSubject(issue.field)}: {t[issue.key]}</button></li>)}</ul></section>}
    <ConfirmDestructiveDialog isOpen={editor.deleteId !== null} onOpenChange={(open) => { if (!open) editor.setDeleteId(null); }} title={t.deleteTitle} confirmLabel={t.remove} pendingLabel={t.deleting} keepLabel={t.keep} onConfirm={editor.confirmDelete}><p>{t.deleteHint}</p></ConfirmDestructiveDialog>
    <ConfirmDestructiveDialog isOpen={editor.pendingTemplate !== null} onOpenChange={(open) => { if (!open) editor.setPendingTemplate(null); }} title={t.replaceTitle} confirmLabel={t.replace} pendingLabel={t.savingTemplate} keepLabel={t.keep} onConfirm={async () => { editor.applyTemplate(editor.pendingTemplate ?? ""); }}><p>{t.replaceHint}</p></ConfirmDestructiveDialog>
  </div>;
}
