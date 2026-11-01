"use client";

import { useState } from "react";
import { useLocale } from "next-intl";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { estimateTicketFees, type EventPolicyConfig } from "@/lib/organization/event-policy";
import { CREATOR_INPUT } from "./creator-fields";
import { TicketField } from "./ticketing-fields";
import { usePolicyCopy } from "./policy-copy";

/** Manager-only fee explanation and ticket-class-driven estimate, all money kept in integer VND. */
export function PolicyFees({ values, fees }: { values: EventDraftValues; fees: NonNullable<EventPolicyConfig["fees"]> }) {
  const t = usePolicyCopy();
  const locale = useLocale() === "en" ? "en" : "vi";
  const { formatMoney, formatDeduction, formatRateBp } = useOrgFormatters();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const classes = fees.ticketTypes ?? values.ticketing.ticketClasses.map(({ id, name, price }) => ({ id, name, estimate: price !== null && Number.isSafeInteger(price) && price >= 0 ? estimateTicketFees(price, fees) : null }));
  const selected = classes.find((ticket) => ticket.id === selectedId) ?? classes[0];
  const estimate = selected?.estimate;
  return <section aria-labelledby="policy-fees-title" className="flex flex-col gap-lg border-t border-border pt-xl">
    <h2 id="policy-fees-title" className="text-headline-sm">{t.fees}</h2>
    <dl><div className="flex items-baseline justify-between gap-lg"><dt className="text-body-sm">{t.feeRate}</dt><dd className="text-label-lg tabular-nums">{formatRateBp(fees.estimatedFeeRateBp)}</dd></div></dl>
    <p className="text-body-sm text-ink-subtle">{t.feeLock}</p>
    <h3 className="text-label-lg">{t.example}</h3>
    {!selected ? <p className="text-body-sm text-ink-subtle">{t.noTicket}</p> : <>
      <TicketField id="policy-fee-ticket" label={t.chooseTicket}><select id="policy-fee-ticket" value={selected.id} onChange={(event) => setSelectedId(event.target.value)} className={CREATOR_INPUT}>{classes.map((ticket, index) => <option key={ticket.id} value={ticket.id}>{ticket.name[locale] || `${t.chooseTicket} ${index + 1}`}</option>)}</select></TicketField>
      {estimate ? <><dl className="text-body-sm">{[[t.ticketPrice, formatMoney(estimate.price)], [`${t.platformFee} · ${formatRateBp(fees.estimatedFeeRateBp)}`, formatDeduction(estimate.platform)], [`${t.gatewayFee} · ${formatRateBp(fees.gatewayPaymentFeeRateBp)}`, formatDeduction(estimate.gateway)]].map(([label, amount]) => <div key={label} className="flex items-baseline justify-between gap-lg border-b border-border py-md"><dt>{label}</dt><dd className="shrink-0 tabular-nums">{amount}</dd></div>)}<div className="flex items-baseline justify-between gap-lg border-t-2 border-border-strong py-lg"><dt className="text-label-md">{t.net}</dt><dd className="shrink-0 text-price-md tabular-nums">{formatMoney(estimate.net)}</dd></div></dl><p className="text-body-sm text-ink-muted">{t.formula}</p><p className="text-body-sm text-ink-subtle">{t.estimateHint}</p></> : <p className="text-body-sm text-ink-subtle">{t.invalidPrice}</p>}
    </>}
  </section>;
}
