"use client";

import { useState } from "react";
import { Controller, useFormContext } from "react-hook-form";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { Button } from "@/components/ui/button";
import { LocalizedTextField } from "../event-creator/creator-fields";
import { BannerEditor } from "../event-creator/banner-editor";
import { FaqEditor } from "../event-creator/faq-editor";
import { RichTextEditor } from "../event-creator/rich-text-editor";
import { RefundPolicySummary } from "@/components/events/refund-policy-summary";
import { toBuyerRefundPolicy } from "@/lib/organization/event-policy";
import { useEditCopy } from "./edit-copy";

/** Approved event information; policies remain part of this region instead of a numbered wizard. */
export function EditInformation({ values }: { values: EventDraftValues }) {
  const t = useEditCopy();
  // Opens on the language the organizer writes in; the other tab edits the optional translation.
  const [language, setLanguage] = useState<"vi" | "en">(values.contentLocale);
  const { control } = useFormContext<EventDraftValues>();
  return <div className="flex min-w-0 flex-col gap-2xl">
    <LocalizedTextField path="name" label={t.name} reviewFlag={t.flag} withTranslation />
    <section className="flex flex-col gap-lg border-t border-border pt-xl"><LocalizedTextField path="venue.name" label={t.venue} reviewFlag={t.flag} withTranslation /><LocalizedTextField path="venue.address" label={t.address} reviewFlag={t.flag} withTranslation /></section>
    <section className="flex flex-col gap-lg border-t border-border pt-xl"><BannerEditor /></section>
    <section className="flex min-w-0 flex-col gap-lg border-t border-border pt-xl" aria-labelledby="edit-description-title"><h3 id="edit-description-title" className="text-headline-sm">{t.description}</h3><div className="flex flex-wrap gap-sm" role="group" aria-label={t.description}>{(["vi", "en"] as const).map((lang) => <Button key={lang} variant="secondary" size="compact" aria-pressed={language === lang} onClick={() => setLanguage(lang)}>{t[lang]}</Button>)}</div><Controller key={language} control={control} name={`description.${language}`} render={({ field }) => <RichTextEditor id={`edit-description-${language}`} lang={language} value={field.value} onChange={field.onChange} label={`${t.description} · ${t[language]}`} />} /></section>
    <FaqEditor />
    <section className="flex min-w-0 flex-col gap-lg border-t border-border pt-xl" aria-labelledby="edit-policy-title">
      <h3 id="edit-policy-title" className="text-headline-sm">{t.refundPolicy}</h3>
      <p className="text-body-sm text-ink-subtle">{t.policyHint}</p>
      <RefundPolicySummary policy={toBuyerRefundPolicy(values.refundPolicy)} />
      <p className="bg-info-surface p-lg text-body-sm">{t.cancelRefund}</p>
    </section>
  </div>;
}
