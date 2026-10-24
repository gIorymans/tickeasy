"use client";

import { TicketClassInfo, TicketClassPrice } from "@/components/events/ticket-class-info";
import type { TicketClassOffer } from "@/lib/events/event-detail-state";
import type { DraftTicketing } from "@/lib/organization/event-ticketing";
import { useTicketingCopy } from "./ticketing-copy";

/** Buyer components show complete draft classes at their standard price, without simulating sales. */
export function TicketingPreview({ value, lang }: { value: DraftTicketing; lang: "vi" | "en" }) {
  const t = useTicketingCopy();
  const offers = value.ticketClasses.flatMap((item): TicketClassOffer[] => {
    if (!item.name[lang].trim() || item.price === null || item.maxPerOrder === null || !item.saleStartAt || !item.saleEndAt) return [];
    return [{ ticketClass: { id: item.id, name: item.name[lang], listPrice: item.price, zoneNames: value.zones.filter((zone) => item.zones.includes(zone.id)).map((zone) => zone.name), zoneIds: item.zones, seatType: item.seatType, maxPerOrder: item.maxPerOrder, saleStartAt: item.saleStartAt, saleEndAt: item.saleEndAt, earlyBird: null, groupDiscount: null }, currentPrice: item.price, activeEarlyBird: null }];
  });
  if (!offers.length) return null;
  return <section className="flex min-w-0 flex-col gap-lg" aria-label={t.tiers}><h3 className="text-headline-sm">{t.tiers}</h3><p className="text-body-sm text-ink-subtle">{t.standardPreview}</p><ul className="divide-y divide-border">{offers.map((offer) => <li key={offer.ticketClass.id} className="flex flex-wrap items-start justify-between gap-lg py-lg"><TicketClassInfo offer={offer} /><TicketClassPrice offer={offer} /></li>)}</ul></section>;
}
