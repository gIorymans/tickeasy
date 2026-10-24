"use client";

import { useState } from "react";
import { Controller, useFormContext } from "react-hook-form";
import { useLocale } from "next-intl";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { Button } from "@/components/ui/button";
import { BilingualTextField } from "../event-creator/creator-fields";
import { BannerEditor } from "../event-creator/banner-editor";
import { FaqEditor } from "../event-creator/faq-editor";
import { RichTextEditor } from "../event-creator/rich-text-editor";
import { PolicyPreview } from "../event-creator/policy-preview";
import { getPolicyIssues } from "@/lib/organization/event-policy";
import { EditNumber, ReviewFlag } from "./edit-fields";
import { useEditCopy } from "./edit-copy";

/** Approved event information; policies remain part of this region instead of a numbered wizard. */
export function EditInformation({ values, maxRefundRateBp }: { values: EventDraftValues; maxRefundRateBp: number }) {
  const t = useEditCopy();
  const [language, setLanguage] = useState<"vi" | "en">(useLocale() === "en" ? "en" : "vi");
  const { control, setValue } = useFormContext<EventDraftValues>();
  const policyIssues = getPolicyIssues(values, maxRefundRateBp);
  const tierError = (index: number, field: string) => policyIssues.some((issue) => issue.field === `refundPolicy.tiers.${index}.${field}`) ? t.policyError : undefined;
  return <div className="flex min-w-0 flex-col gap-2xl">
    <BilingualTextField path="name" label={t.name} reviewFlag={t.flag} />
    <section className="flex flex-col gap-lg border-t border-border pt-xl"><BilingualTextField path="venue.name" label={t.venue} reviewFlag={t.flag} /><BilingualTextField path="venue.address" label={t.address} reviewFlag={t.flag} /></section>
    <section className="flex flex-col gap-lg border-t border-border pt-xl"><BannerEditor /></section>
    <section className="flex min-w-0 flex-col gap-lg border-t border-border pt-xl" aria-labelledby="edit-description-title"><h3 id="edit-description-title" className="text-headline-sm">{t.description}</h3><div className="flex flex-wrap gap-sm" role="group" aria-label={t.description}>{(["vi", "en"] as const).map((lang) => <Button key={lang} variant="secondary" size="compact" aria-pressed={language === lang} onClick={() => setLanguage(lang)}>{t[lang]}</Button>)}</div><Controller key={language} control={control} name={`description.${language}`} render={({ field }) => <RichTextEditor id={`edit-description-${language}`} lang={language} value={field.value} onChange={field.onChange} label={`${t.description} · ${t[language]}`} />} /></section>
    <FaqEditor />
    <section className="flex min-w-0 flex-col gap-lg border-t border-border pt-xl" aria-labelledby="edit-policy-title"><h3 id="edit-policy-title" className="flex flex-wrap items-center gap-sm text-headline-sm">{t.refundPolicy}<ReviewFlag /></h3><p className="text-body-sm text-ink-subtle">{t.policyHint} {t.maxRefund}: {maxRefundRateBp / 100}%.</p><fieldset><legend className="sr-only">{t.refundPolicy}</legend>{(["NON_REFUNDABLE", "TIERED"] as const).map((type) => <label key={type} className="flex min-h-tap-min items-center gap-md text-body-md"><input type="radio" name="edit-refund-type" checked={values.refundPolicy.type === type} onChange={() => setValue("refundPolicy.type", type, { shouldDirty: true })} className="size-xl accent-ink" />{type === "TIERED" ? t.tiered : t.none}</label>)}</fieldset>
      {values.refundPolicy.type === "TIERED" && <><div className="flex flex-col gap-lg">{values.refundPolicy.tiers.map((tier, index) => <div key={tier.id} className="grid min-w-0 gap-md border-b border-border pb-lg sm:grid-cols-2"><EditNumber id={`edit-refund-days-${index}`} label={t.days} review error={tierError(index, "minHoursBeforeSession")} value={tier.minHoursBeforeSession === null ? null : tier.minHoursBeforeSession / 24} onChange={(value) => setValue(`refundPolicy.tiers.${index}.minHoursBeforeSession`, value === null ? null : value * 24, { shouldDirty: true })} /><EditNumber id={`edit-refund-rate-${index}`} label={t.rate} review error={tierError(index, "refundRateBp")} value={tier.refundRateBp === null ? null : tier.refundRateBp / 100} onChange={(value) => setValue(`refundPolicy.tiers.${index}.refundRateBp`, value === null ? null : value * 100, { shouldDirty: true })} /><Button variant="tertiary" size="compact" className="justify-self-start text-danger" onClick={() => setValue("refundPolicy.tiers", values.refundPolicy.tiers.filter((_, i) => i !== index), { shouldDirty: true })}>{t.remove}</Button></div>)}</div>{values.refundPolicy.tiers.length === 0 && <p className="text-body-sm text-danger">{t.policyError}</p>}<Button variant="secondary" size="compact" className="self-start" onClick={() => setValue("refundPolicy.tiers", [...values.refundPolicy.tiers, { id: crypto.randomUUID(), minHoursBeforeSession: null, refundRateBp: null }], { shouldDirty: true })}>{t.addTier}</Button></>}
      <p className="bg-info-surface p-lg text-body-sm">{t.cancelRefund}</p><PolicyPreview values={values} cap={maxRefundRateBp} />
    </section>
  </div>;
}
