"use client";

import { useFormContext } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Plus, Trash2 } from "lucide-react";
import { IconButton } from "../ui/icon-button";
import { useEventPolicyConfig } from "@/hooks/use-event-policy-config";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { defaultSaleEndsAt, defaultSaleStartsAt, followingEndsAt, sessionLocalValue } from "@/lib/organization/event-sessions";
import { getPolicyIssues, type DraftRefundTier, type PolicyIssue } from "@/lib/organization/event-policy";
import { useOrgWorkspace } from "../org-workspace-context";
import { SkeletonBlock } from "../ui/skeleton-block";
import { TicketDateField, TicketNumberField } from "./ticketing-fields";
import { PolicyFees } from "./policy-fees";
import { PolicyPreview } from "./policy-preview";
import { usePolicyCopy } from "./policy-copy";

/** Event creation step four; edits stay in the shared draft and survive returning to earlier steps. */
export function PolicyEditor({ eventId, values, onEditTickets, ticketWindowInvalid }: { eventId: string; values: EventDraftValues; onEditTickets: () => void; ticketWindowInvalid: boolean }) {
  const t = usePolicyCopy();
  const config = useEventPolicyConfig(eventId);
  const { can } = useOrgWorkspace();
  const { formatCount, formatRateBp } = useOrgFormatters();
  const { setValue } = useFormContext<EventDraftValues>();
  const changeSaleTime = (field: "saleStartAt" | "saleEndAt", value: string | null) => {
    if (field === "saleStartAt" && value) setValue("saleEndAt", followingEndsAt(values.saleStartAt, values.saleEndAt, value, defaultSaleEndsAt), { shouldDirty: true });
    setValue(field, value, { shouldDirty: true });
  };
  const cap = config.data?.data.buyerCancellationMaxRefundRateBp ?? null;
  const ticketLimit = config.data?.data.maxTicketsPerAccountLimit ?? null;
  const issues = getPolicyIssues(values, cap, ticketLimit);
  const message = (key: PolicyIssue["key"]) => t[key].replace("{max}", ticketLimit === null ? "" : formatCount(ticketLimit));
  const error = (field: string) => { const issue = issues.find((entry) => entry.field === field); return issue ? message(issue.key) : undefined; };
  const updateTier = (index: number, patch: Partial<DraftRefundTier>) => setValue("refundPolicy.tiers", values.refundPolicy.tiers.map((tier, i) => i === index ? { ...tier, ...patch } : tier), { shouldDirty: true });
  const focusIssue = (field: string) => {
    const element = document.getElementById(`draft-${field}`);
    element?.scrollIntoView({ block: "center" });
    if (element?.matches("input,select,button")) element.focus();
    else element?.querySelector<HTMLElement>("input,button")?.focus();
  };
  const issueLabel = (issue: PolicyIssue) => {
    if (issue.field.startsWith("refundPolicy.tiers.")) return `${t.tier} ${Number(issue.field.split(".")[2]) + 1}: ${message(issue.key)}`;
    const label = issue.field === "saleStartAt" ? t.saleStartAt : issue.field === "saleEndAt" ? t.saleEndAt : issue.field.startsWith("salesPolicy") ? t.accountLimit : t.tiers;
    return `${label}: ${message(issue.key)}`;
  };
  return <div className="flex min-w-0 flex-col gap-2xl">
    <section aria-labelledby="sales-policy-title" className="flex min-w-0 flex-col gap-xl">
      <header className="flex flex-col gap-xs"><h2 id="sales-policy-title" className="text-headline-sm">{t.sales}</h2><p className="text-body-sm text-ink-subtle">{t.salesHint} · {t.timezone}</p></header>
      <div><div className="grid min-w-0 gap-lg sm:grid-cols-2">{(["saleStartAt", "saleEndAt"] as const).map((field) => <TicketDateField key={field} id={`draft-${field}`} label={t[field]} value={values[field]} defaultValue={sessionLocalValue(field === "saleStartAt" ? defaultSaleStartsAt() : defaultSaleEndsAt(values.saleStartAt ?? defaultSaleStartsAt()))} onChange={(value) => changeSaleTime(field, value)} error={error(field)} />)}</div></div>
      {ticketWindowInvalid && <div className="flex flex-wrap items-center gap-sm text-body-sm text-danger"><p>{t.ticketWindow}</p><Button variant="tertiary" size="compact" onClick={onEditTickets}>{t.editTickets}</Button></div>}
      <TicketNumberField id="draft-salesPolicy.maxTicketsPerAccount" label={t.accountLimit} value={values.salesPolicy.maxTicketsPerAccount} onChange={(value) => setValue("salesPolicy.maxTicketsPerAccount", value, { shouldDirty: true })} error={error("salesPolicy.maxTicketsPerAccount")} hint={t.accountHint} />
      {([{ key: "recipientIdentityRequired", label: t.identity, hint: t.identityHint }] as const).map(({ key, label, hint }) => <div key={key}><label className="flex min-h-tap-min cursor-pointer items-center gap-md text-label-md"><input type="checkbox" className="size-xl shrink-0 accent-ink" checked={values.salesPolicy[key]} onChange={(event) => setValue(`salesPolicy.${key}`, event.target.checked, { shouldDirty: true })} aria-describedby={`policy-${key}-hint`} />{label}</label><p id={`policy-${key}-hint`} className="pl-[calc(var(--spacing-xl)+var(--spacing-md))] text-body-sm text-ink-subtle">{hint}</p></div>)}
    </section>
    <section aria-labelledby="refund-policy-title" className="flex min-w-0 flex-col gap-lg border-t border-border pt-xl">
      <h2 id="refund-policy-title" className="text-headline-sm">{t.refund}</h2>
      <fieldset className="flex flex-col gap-sm"><legend className="sr-only">{t.refund}</legend>{([{ type: "NON_REFUNDABLE", label: t.none }, { type: "TIERED", label: t.tiered }] as const).map(({ type, label }) => <label key={type} className="flex min-h-tap-min cursor-pointer items-center gap-md text-body-md"><input type="radio" name="refund-policy-template" value={type} checked={values.refundPolicy.type === type} onChange={() => setValue("refundPolicy.type", type, { shouldDirty: true })} className="size-xl accent-ink" />{label}</label>)}</fieldset>
      {config.isPending && <div role="status" className="flex flex-col gap-sm"><p className="text-body-sm text-ink-subtle">{t.loading}</p><SkeletonBlock className="h-tap-min" /></div>}
      {config.isError && <div role="alert" className="flex flex-col items-start gap-md bg-danger-surface p-lg"><p className="text-body-sm">{t.configError}</p><Button variant="secondary" size="compact" disabled={config.isFetching} onClick={() => void config.refetch()}>{t.retry}</Button></div>}
      {values.refundPolicy.type === "TIERED" && <div id="draft-refundPolicy.tiers" className="flex min-w-0 flex-col gap-lg">
        <div className="flex flex-col gap-xs"><h3 className="text-label-lg">{t.tiers}</h3><p className="text-body-sm text-ink-subtle">{t.tierHint}{cap !== null && <> {t.capPrefix} <strong className="font-semibold text-ink">{formatRateBp(cap)}</strong> {t.capSuffix}</>}</p></div>
        {values.refundPolicy.tiers.length === 0 && <p className="border-y border-border py-lg text-body-sm text-ink-subtle">{t.noTiers}</p>}
        {values.refundPolicy.tiers.length > 0 && <table className="block w-full table-fixed text-left sm:table">
          <caption className="sr-only">{t.tiers}</caption>
          <tbody className="block sm:table-row-group">{values.refundPolicy.tiers.map((tier, index) => <tr key={tier.id} className="flex min-w-0 flex-col gap-md border-b border-border py-lg sm:table-row">
            <th scope="row" className="text-label-md sm:w-4xl sm:py-lg sm:pr-md">{t.tier} {index + 1}</th>
            <td className="sm:py-lg sm:pr-md"><TicketNumberField id={`draft-refundPolicy.tiers.${index}.minHoursBeforeSession`} label={t.days} value={tier.minHoursBeforeSession === null ? null : tier.minHoursBeforeSession / 24} onChange={(value) => updateTier(index, { minHoursBeforeSession: value === null ? null : value * 24 })} error={error(`refundPolicy.tiers.${index}.minHoursBeforeSession`)} /></td>
            <td className="sm:py-lg sm:pr-md"><TicketNumberField id={`draft-refundPolicy.tiers.${index}.refundRateBp`} label={t.rate} decimal value={tier.refundRateBp === null ? null : tier.refundRateBp / 100} onChange={(value) => updateTier(index, { refundRateBp: value === null ? null : Math.round(value * 100 * 1e8) / 1e8 })} error={error(`refundPolicy.tiers.${index}.refundRateBp`)} /></td>
            <td className="sm:w-3xl sm:py-lg sm:align-bottom"><IconButton icon={Trash2} tone="danger" label={`${t.remove} ${index + 1}`} onClick={() => setValue("refundPolicy.tiers", values.refundPolicy.tiers.filter((item) => item.id !== tier.id), { shouldDirty: true })} /></td>
          </tr>)}</tbody>
        </table>}
        <Button variant="secondary" size="compact" className="self-start" onClick={() => setValue("refundPolicy.tiers", [...values.refundPolicy.tiers, { id: crypto.randomUUID(), minHoursBeforeSession: null, refundRateBp: null }], { shouldDirty: true })}><Plus className="size-5" strokeWidth={1.75} aria-hidden="true" />{t.add}</Button>
      </div>}
    </section>
    <PolicyPreview values={values} cap={cap} className="border-t border-border pt-xl lg:hidden" />
    {can("viewFinance") && config.isSuccess && config.data.data.fees && <PolicyFees values={values} fees={config.data.data.fees} />}
    {(issues.length > 0 || ticketWindowInvalid || !config.isSuccess) && <section aria-labelledby="policy-issues-title" className="border-t border-border pt-xl"><h3 id="policy-issues-title" className="text-label-md">{t.errors}</h3><ul id="policy-issues" className="mt-sm list-disc pl-xl text-body-sm text-danger">{issues.map((issue) => <li key={`${issue.field}-${issue.key}`}><button type="button" className="min-h-tap-min text-left underline underline-offset-4" onClick={() => focusIssue(issue.field)}>{issueLabel(issue)}</button></li>)}{ticketWindowInvalid && <li><button type="button" className="min-h-tap-min text-left underline underline-offset-4" onClick={onEditTickets}>{t.ticketWindow}</button></li>}{!config.isSuccess && <li className="py-sm">{config.isPending ? t.loading : t.configError}</li>}</ul></section>}
  </div>;
}
