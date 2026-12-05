"use client";
import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { useState } from "react";
import { useLocale } from "next-intl";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { isApiError } from "@/lib/api/api-error";
import { groupOfferIssues } from "@/lib/organization/promotions";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { saveOrgGroupOffer } from "@/services/org-promotions-service";
import type { GroupOfferValues, OrgGroupOfferDto, OrgPromotionsDto } from "@/types/org-promotions";
import { TicketField, TicketNumberField } from "../event-creator/ticketing-fields";
import { CREATOR_INPUT } from "../event-creator/creator-fields";
import { usePromotionsCopy } from "./promotions-copy";

/** Automatic group offers are edited with explicit class and minimum quantity conditions. */
export function GroupOffers({ data, eventId, readOnly }: { data: OrgPromotionsDto; eventId: string; readOnly: boolean }) {
  const t = usePromotionsCopy(); const locale = useLocale() === "en" ? "en" : "vi"; const f = useOrgFormatters();
  const [editing, setEditing] = useState<OrgGroupOfferDto | "new" | null>(null);
  return <section aria-labelledby="group-offers-title" className="flex flex-col gap-lg bg-surface p-lg sm:p-xl"><div className="flex flex-wrap items-start justify-between gap-lg"><div className="flex flex-col gap-sm"><h3 id="group-offers-title" className="text-headline-sm">{t.group}</h3><p className="text-body-sm text-ink-muted">{t.groupIntro}</p></div>{!readOnly && !editing && data.ticket_classes.some((item) => (item.price ?? 0) > 0 && (item.maxPerOrder ?? 0) >= 2) && <Button variant="secondary" size="compact" onClick={() => setEditing("new")}>{t.addGroup}</Button>}</div>
    {!data.group_offers.length && <p className="text-body-sm text-ink-subtle">{t.noGroups}</p>}
    <ul className="divide-y divide-border">{data.group_offers.map((offer) => <li key={offer.id} className="flex flex-wrap items-center justify-between gap-lg py-lg"><div className="flex flex-col gap-xs"><p className="text-label-md">{data.ticket_classes.find((item) => item.id === offer.ticket_class_id)?.name[locale]}</p><p className="text-body-sm tabular-nums">{t.fromWord} {f.formatCount(offer.minimum_quantity ?? 0)} {t.tickets} · {t.discount} {offer.discount_type === "PERCENTAGE" ? f.formatRate((offer.discount_value ?? 0) / 100) : f.formatMoney(offer.discount_value ?? 0)}</p></div>{!readOnly && <Button variant="tertiary" size="compact" onClick={() => setEditing(offer)} aria-label={`${t.editGroup}: ${data.ticket_classes.find((item) => item.id === offer.ticket_class_id)?.name[locale]}`}>{t.edit}</Button>}</li>)}</ul>
    {editing && <GroupOfferEditor key={editing === "new" ? "new" : editing.id} eventId={eventId} data={data} initial={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
  </section>;
}

function GroupOfferEditor({ data, eventId, initial, onClose }: { data: OrgPromotionsDto; eventId: string; initial: OrgGroupOfferDto | null; onClose: () => void }) {
  const t = usePromotionsCopy(); const locale = useLocale() === "en" ? "en" : "vi"; const client = useQueryClient(); const apiMessage = useApiErrorMessage();
  const [values, setValues] = useState<GroupOfferValues>(initial ?? { ticket_class_id: "", minimum_quantity: 4, discount_type: "PERCENTAGE", discount_value: null });
  const [attempted, setAttempted] = useState(false);
  const ticket = data.ticket_classes.find((item) => item.id === values.ticket_class_id);
  const issues = groupOfferIssues(values, ticket?.maxPerOrder ?? 0);
  const error = (key: keyof GroupOfferValues) => attempted && issues[key] ? t.errors[issues[key]] : undefined;
  const patch = <Key extends keyof GroupOfferValues>(key: Key, value: GroupOfferValues[Key]) => setValues((previous) => ({ ...previous, [key]: value }));
  const mutation = useMutation({ mutationFn: () => saveOrgGroupOffer(eventId, initial?.id ?? null, values), onSuccess: async () => { await client.invalidateQueries({ queryKey: ["org", "promotions", eventId] }); onClose(); } });
  return <form className="flex max-w-reading-max flex-col gap-lg border-t border-border pt-xl" noValidate onSubmit={(event) => { event.preventDefault(); setAttempted(true); if (!Object.keys(issues).length && !mutation.isPending) mutation.mutate(); }}>
    <h4 className="text-label-lg">{initial ? t.editGroup : t.addGroup}</h4><fieldset disabled={mutation.isPending} className="flex min-w-0 flex-col gap-lg"><TicketField id="group-class" label={t.groupClass} error={error("ticket_class_id")}><select id="group-class" className={CREATOR_INPUT} value={values.ticket_class_id} aria-invalid={!!error("ticket_class_id")} aria-describedby={error("ticket_class_id") ? "group-class-error" : undefined} onChange={(event) => patch("ticket_class_id", event.target.value)}><option value="">{t.chooseClass}</option>{data.ticket_classes.filter((item) => (item.price ?? 0) > 0 && (item.maxPerOrder ?? 0) >= 2).map((item) => <option key={item.id} value={item.id}>{item.name[locale]}</option>)}</select></TicketField>
    <TicketNumberField id="group-minimum" label={t.groupMinimum} value={values.minimum_quantity} onChange={(value) => patch("minimum_quantity", value)} error={error("minimum_quantity")} hint={`${t.groupLimit}${ticket ? `: ${ticket.maxPerOrder}` : ""}`} />
    <div className="grid min-w-0 gap-lg sm:grid-cols-2"><TicketField id="group-type" label={t.type}><select id="group-type" className={CREATOR_INPUT} value={values.discount_type} onChange={(event) => patch("discount_type", event.target.value === "PERCENTAGE" ? "PERCENTAGE" : "FIXED_AMOUNT")}><option value="PERCENTAGE">{t.percentage}</option><option value="FIXED_AMOUNT">{t.fixed}</option></select></TicketField><TicketNumberField id="group-value" label={values.discount_type === "PERCENTAGE" ? `${t.value} (%)` : t.value} value={values.discount_value} onChange={(value) => patch("discount_value", value)} money={values.discount_type === "FIXED_AMOUNT"} decimal={values.discount_type === "PERCENTAGE"} error={error("discount_value")} /></div>
    {mutation.isError && <p role="alert" className="text-body-sm text-danger">{(isApiError(mutation.error) && t.groupSaveErrors[mutation.error.code]) || apiMessage(mutation.error) || t.saveError}</p>}<div className="flex flex-wrap gap-md"><Button type="submit" variant="secondary" size="compact">{mutation.isPending ? t.saving : t.saveGroup}</Button><Button variant="tertiary" size="compact" onClick={onClose}>{t.cancel}</Button></div></fieldset>
  </form>;
}
