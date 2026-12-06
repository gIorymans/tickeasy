"use client";
import { useLocale } from "next-intl";
import { useFormContext } from "react-hook-form";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { getTicketingIssues, newTicketClass } from "@/lib/organization/event-ticketing";
import { useQuery } from "@tanstack/react-query";
import { loadOrgSeatTemplate } from "@/services/org-seat-template-service";
import { SeatTemplatePreview } from "../event-creator/seat-template-preview";
import { SkeletonBlock } from "../ui/skeleton-block";
import { TicketOffersEditor } from "../event-creator/ticket-offers-editor";
import type { OrgEventEditData } from "@/types/org-event-edit";
import { Link } from "@/i18n/navigation";
import { Pencil } from "lucide-react";
import { IconButton } from "../ui/icon-button";
import { ORG_ROUTES } from "@/config/org-routes";
import { Button } from "@/components/ui/button";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { LocalizedTextField, CREATOR_INPUT } from "../event-creator/creator-fields";
import { EditField, EditNumber, ReviewFlag } from "./edit-fields";
import { useEditCopy } from "./edit-copy";
import { useEditorReadOnly } from "../event-creator/read-only-context";

/** Inventory constraints apply to every performance; the maximum sold count is the lower bound. */
export function EditTicketing({ values, data, issues }: { values: EventDraftValues; data: OrgEventEditData; issues: { field: string; key: string }[] }) {
  const t = useEditCopy(); const locale = useLocale() === "en" ? "en" : "vi";
  const { setValue } = useFormContext<EventDraftValues>(); const { formatCount } = useOrgFormatters(); const readOnly = useEditorReadOnly();
  // Seat positions live in the template; the event keeps only its zones.
  const templateId = values.ticketing.templateId;
  const template = useQuery({ queryKey: ["org-seat-template", templateId], queryFn: () => loadOrgSeatTemplate(templateId ?? ""), enabled: templateId !== null, retry: false, staleTime: 5 * 60_000 });
  const ticketingIssues = getTicketingIssues(values.ticketing, values.venue.maxCapacity, values.saleStartAt, values.saleEndAt);
  return <div className="flex min-w-0 flex-col gap-xl"><p className="text-body-sm text-ink-muted">{values.venue.maxCapacity !== null && <>{t.capacity}: <strong>{formatCount(values.venue.maxCapacity)}</strong> · </>}{t.timezone}</p>
    <section className="flex flex-col gap-md border-b border-border pb-xl" aria-labelledby="edit-seat-map"><header className="flex items-center justify-between gap-md"><h3 id="edit-seat-map" className="text-headline-sm">{t.seatMap}</h3>{!readOnly && (data.seatMapLocked ? <IconButton icon={Pencil} label={t.editMap} disabled aria-describedby="seat-map-reason" /> : <Link href={ORG_ROUTES.seatMaps} aria-label={t.editMap} title={t.editMap} className="inline-flex size-tap-min shrink-0 items-center justify-center rounded-sm text-ink-muted hover:bg-neutral hover:text-ink"><Pencil className="size-5" strokeWidth={1.75} aria-hidden="true" /></Link>)}</header>{!readOnly && <p id="seat-map-reason" className="text-body-sm text-ink-subtle">{data.seatMapLocked ? t.locked : t.mapInfo}</p>}{templateId && template.isPending ? <SkeletonBlock className="h-4xl" /> : <SeatTemplatePreview zones={values.ticketing.zones} seats={template.data?.data?.seats} />}</section>
    {values.ticketing.ticketClasses.map((ticket, index) => {
      const previous = data.values.ticketing.ticketClasses.find((item) => item.id === ticket.id); const added = !previous;
      const prefix = `ticketing.ticketClasses.${index}` as const;
      const error = (key: string) => issues.find((issue) => issue.field === `${prefix}.${key}`);
      return <section key={ticket.id} className="flex min-w-0 flex-col gap-lg border-b border-border pb-xl" aria-labelledby={`ticket-class-${index}`}><h3 id={`ticket-class-${index}`} className="flex flex-wrap items-center gap-sm text-headline-sm">{ticket.name[locale] || t.newClass}{added && <ReviewFlag />}</h3>{added ? <><LocalizedTextField path={`${prefix}.name`} label={t.className} reviewFlag={t.flag} withTranslation /><div className="grid min-w-0 gap-lg sm:grid-cols-2"><EditField id={`edit-type-${index}`} label={t.seatType}><select id={`edit-type-${index}`} value={ticket.seatType} onChange={(event) => { setValue(`${prefix}.seatType`, event.target.value === "GA" ? "GA" : "NUMBERED", { shouldDirty: true }); setValue(`${prefix}.zones`, [], { shouldDirty: true }); }} className={CREATOR_INPUT}><option value="GA">{t.ga}</option><option value="NUMBERED">{t.numbered}</option></select></EditField><EditField id={`edit-zone-${index}`} label={t.zone} error={error("zones") ? t.ticketError : undefined}><select id={`edit-zone-${index}`} aria-invalid={Boolean(error("zones"))} aria-describedby={error("zones") ? `edit-zone-${index}-error` : undefined} value={ticket.zones[0] ?? ""} onChange={(event) => setValue(`${prefix}.zones`, [event.target.value], { shouldDirty: true })} className={CREATOR_INPUT}><option value="">{t.selectZone}</option>{values.ticketing.zones.filter((zone) => zone.type === (ticket.seatType === "GA" ? "GA" : "SEATED")).map((zone) => <option key={zone.id} value={zone.id}>{zone.name}</option>)}</select></EditField></div></> : <p className="text-body-sm text-ink-subtle">{ticket.seatType === "GA" ? t.ga : t.numbered} · {values.ticketing.zones.filter((zone) => ticket.zones.includes(zone.id)).map((zone) => zone.name).join(", ")}</p>}
        <div className="grid min-w-0 gap-lg sm:grid-cols-2"><EditNumber id={`edit-price-${index}`} label={t.price} review value={ticket.price} onChange={(value) => setValue(`${prefix}.price`, value, { shouldDirty: true })} money error={error("price") ? t.ticketError : undefined} /><EditNumber id={`edit-quantity-${index}`} label={t.totalQuantity} review value={ticket.totalQuantity} onChange={(value) => setValue(`${prefix}.totalQuantity`, value, { shouldDirty: true })} error={error("totalQuantity") ? error("totalQuantity")?.key === "sold" ? t.soldError : t.capacityError : undefined} /></div>
        {added && !readOnly && <><p className="text-body-sm text-ink-subtle">{t.newHint}</p><Button variant="tertiary" size="compact" className="self-start text-danger" onClick={() => setValue("ticketing.ticketClasses", values.ticketing.ticketClasses.filter((_, itemIndex) => itemIndex !== index), { shouldDirty: true })}>{t.remove}</Button></>}
        <TicketOffersEditor item={ticket} index={index} issues={ticketingIssues} onChange={(offers) => setValue(`${prefix}.offers`, offers, { shouldDirty: true })} />
      </section>;
    })}
    {!readOnly && <><Button variant="secondary" size="compact" className="self-start" onClick={() => setValue("ticketing.ticketClasses", [...values.ticketing.ticketClasses, { ...newTicketClass(), saleStartAt: values.saleStartAt, saleEndAt: values.saleEndAt }], { shouldDirty: true })}>{t.addClass}</Button><p className="text-body-sm text-ink-subtle">{t.newFlag}</p></>}
  </div>;
}
