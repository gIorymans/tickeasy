"use client";

import { Controller, useFormContext } from "react-hook-form";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { LocalizedTextField } from "../event-creator/creator-fields";
import { BannerEditor } from "../event-creator/banner-editor";
import { FaqEditor } from "../event-creator/faq-editor";
import { RichTextEditor } from "../event-creator/rich-text-editor";
import { RefundPolicySummary } from "@/components/events/refund-policy-summary";
import { toBuyerRefundPolicy } from "@/lib/organization/event-policy";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { useEditCopy } from "./edit-copy";

/**
 * Approved event information in the event's content language; policies remain part of this region
 * instead of a numbered wizard. English translations are left out until they get their own design.
 */
export function EditInformation({ values }: { values: EventDraftValues }) {
  const t = useEditCopy();
  const language = values.contentLocale;
  const { control } = useFormContext<EventDraftValues>();
  return <div className="flex min-w-0 flex-col gap-2xl">
    <section className="flex min-w-0 flex-col gap-lg" aria-labelledby="edit-general-title">
      <h3 id="edit-general-title" className="text-headline-sm">{t.generalInfo}</h3>
      <LocalizedTextField path="name" label={t.name} reviewFlag={t.flag} />
      <LocalizedTextField path="venue.name" label={t.venue} reviewFlag={t.flag} />
      <LocalizedTextField path="venue.address" label={t.address} reviewFlag={t.flag} />
      <BannerEditor />
      <Controller control={control} name={`description.${language}`} render={({ field }) => <RichTextEditor id={`edit-description-${language}`} lang={language} value={field.value} onChange={field.onChange} label={t.description} />} />
    </section>
    <FaqEditor />
    <SalesPolicySummary values={values} />
    <section className="flex min-w-0 flex-col gap-lg border-t border-border pt-xl" aria-labelledby="edit-policy-title">
      <h3 id="edit-policy-title" className="text-headline-sm">{t.refundPolicy}</h3>
      <RefundPolicySummary policy={toBuyerRefundPolicy(values.refundPolicy)} />
    </section>
  </div>;
}

/** Saved sales policy, read-only here, in the row style of the refund policy below it. */
function SalesPolicySummary({ values }: { values: EventDraftValues }) {
  const t = useEditCopy();
  const { formatCount, formatTableDateTime } = useOrgFormatters();
  const { maxTicketsPerAccount, recipientIdentityRequired } = values.salesPolicy;
  const rows = [
    [t.saleStartAt, values.saleStartAt ? formatTableDateTime(values.saleStartAt) : "—"],
    [t.saleEndAt, values.saleEndAt ? formatTableDateTime(values.saleEndAt) : "—"],
    [t.accountLimit, maxTicketsPerAccount === null ? t.accountDefault : formatCount(maxTicketsPerAccount)],
    [t.recipientIdentity, recipientIdentityRequired ? t.yes : t.no],
  ];
  return <section className="flex min-w-0 flex-col gap-lg border-t border-border pt-xl" aria-labelledby="edit-sales-title">
    <h3 id="edit-sales-title" className="text-headline-sm">{t.salesPolicy}</h3>
    <dl className="flex flex-col divide-y divide-border">{rows.map(([label, value]) => <div key={label} className="flex items-baseline justify-between gap-md py-sm first:pt-0"><dt className="text-body-sm text-ink">{label}</dt><dd className="text-right text-body-sm tabular-nums text-ink">{value}</dd></div>)}</dl>
  </section>;
}
