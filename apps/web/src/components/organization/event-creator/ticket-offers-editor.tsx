"use client";

import { useFormContext } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Plus, Trash2 } from "lucide-react";
import { IconButton } from "../ui/icon-button";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { defaultSaleEndsAt, defaultSaleStartsAt, followingEndsAt, sessionLocalValue } from "@/lib/organization/event-sessions";
import type { DraftOffer, DraftTicketClass, TicketingIssue } from "@/lib/organization/event-ticketing";
import { CREATOR_INPUT } from "./creator-fields";
import { TicketDateField, TicketField, TicketNumberField } from "./ticketing-fields";
import { useTicketingCopy } from "./ticketing-copy";
import { useEditorReadOnly } from "./read-only-context";

/** Automatic prices belong to their ticket class and preserve either time or quantity conditions. */
export function TicketOffersEditor({ item, index, issues, onChange, laterHint = false }: { item: DraftTicketClass; index: number; issues: TicketingIssue[]; onChange: (offers: DraftOffer[]) => void; laterHint?: boolean }) {
  const t = useTicketingCopy();
  const { getValues } = useFormContext<EventDraftValues>();
  const readOnly = useEditorReadOnly();
  // Pickers of an empty offer start from the sale window, or 00:00 today to the next midnight before it is set.
  const defaultStart = () => sessionLocalValue(getValues("saleStartAt") ?? defaultSaleStartsAt());
  const defaultEnd = (startsAt: string) => {
    const saleEndAt = getValues("saleEndAt");
    const endsAt = defaultSaleEndsAt(startsAt);
    return sessionLocalValue(saleEndAt && Date.parse(saleEndAt) < Date.parse(endsAt) ? saleEndAt : endsAt);
  };
  const update = (offerIndex: number, patch: Partial<DraftOffer>) => onChange(item.offers.map((offer, i) => i === offerIndex ? { ...offer, ...patch } : offer));
  return <section className="flex min-w-0 flex-col gap-lg border-t border-border pt-lg" aria-label={t.offers}>
    <h4 className="text-label-lg">{t.offers}</h4>
    {item.offers.map((offer, offerIndex) => {
      const path = `ticketClasses.${index}.offers.${offerIndex}`;
      const error = (field: string) => { const issue = issues.find((issue) => issue.field === `${path}.${field}`); return issue ? t[issue.key] : undefined; };
      return <div key={offer.id} role="group" aria-label={`${t.offers} ${offerIndex + 1}`} className="flex min-w-0 flex-col gap-lg border-b border-border pb-lg">
        <div className="flex items-center justify-between gap-sm"><span className="text-label-md">{t.offers} {offerIndex + 1}</span>{!readOnly && <IconButton icon={Trash2} tone="danger" label={`${t.removeOffer} ${offerIndex + 1}`} onClick={() => onChange(item.offers.filter((entry) => entry.id !== offer.id))} />}</div>
        {laterHint && offerIndex === 0 && <p className="-mt-md text-body-sm text-warning">{t.offerLater}</p>}
        <TicketField id={`draft-${path}.type`} label={t.offerType}><select id={`draft-${path}.type`} value={offer.type} onChange={(event) => update(offerIndex, { type: event.target.value as DraftOffer["type"] })} className={CREATOR_INPUT}><option value="TIME">{t.time}</option><option value="QUANTITY">{t.count}</option></select></TicketField>
        <TicketNumberField id={`draft-${path}.price`} label={t.offerPrice} value={offer.price} money error={error("price")} onChange={(price) => update(offerIndex, { price })} />
        {offer.type === "TIME" ? <div className="grid min-w-0 gap-lg sm:grid-cols-2"><TicketDateField id={`draft-${path}.startsAt`} label={t.offerStart} value={offer.startsAt} defaultValue={defaultStart()} onChange={(startsAt) => update(offerIndex, { startsAt, endsAt: startsAt ? followingEndsAt(offer.startsAt, offer.endsAt, startsAt, defaultSaleEndsAt) : offer.endsAt })} /><TicketDateField id={`draft-${path}.endsAt`} label={t.offerEnd} value={offer.endsAt} defaultValue={offer.startsAt ? defaultEnd(offer.startsAt) : undefined} error={error("endsAt")} onChange={(endsAt) => update(offerIndex, { endsAt })} /></div>
          : <TicketNumberField id={`draft-${path}.quantity`} label={t.firstTickets} value={offer.quantity} error={error("quantity")} onChange={(quantity) => update(offerIndex, { quantity })} />}
      </div>;
    })}
    {readOnly && !item.offers.length && <p className="text-body-sm text-ink-subtle">{t.notSet}</p>}
    {!readOnly && <Button variant="secondary" size="compact" className="self-start" onClick={() => onChange([...item.offers, { id: crypto.randomUUID(), type: "TIME", price: null, startsAt: null, endsAt: null, quantity: null }])}><Plus className="size-5" strokeWidth={1.75} aria-hidden="true" />{t.addOffer}</Button>}
  </section>;
}
