"use client";

import { useFieldArray, useFormContext } from "react-hook-form";
import { Button } from "@/components/ui/button";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { BilingualTextField } from "./creator-fields";
import { useCreatorCopy } from "./creator-copy";

/** Bilingual FAQ CRUD with keyboard-accessible ordering controls. */
export function FaqEditor() {
  const t = useCreatorCopy();
  const { control } = useFormContext<EventDraftValues>();
  const { fields, append, remove, move } = useFieldArray({ control, name: "faqs", keyName: "formKey" });
  return <section className="flex flex-col gap-lg border-t border-border pt-2xl" aria-labelledby="faq-editor-title">
    <h2 id="faq-editor-title" className="text-headline-sm text-ink">{t.faqTitle}</h2>
    {fields.length === 0 && <p className="text-body-sm text-ink-subtle">{t.faqEmpty}</p>}
    {fields.map((item, index) => <fieldset key={item.formKey} className="flex min-w-0 flex-col gap-lg border-b border-border pb-xl">
      <legend className="mb-md text-label-md">{t.faqNumber} {index + 1}</legend>
      <BilingualTextField path={`faqs.${index}.question`} label={t.question} />
      <BilingualTextField path={`faqs.${index}.answer`} label={t.answer} multiline />
      <div className="flex flex-wrap gap-sm">
        <Button variant="tertiary" size="compact" disabled={index === 0} onClick={() => move(index, index - 1)} aria-label={`${t.up}: ${t.faqNumber} ${index + 1}`}>{t.up}</Button>
        <Button variant="tertiary" size="compact" disabled={index === fields.length - 1} onClick={() => move(index, index + 1)} aria-label={`${t.down}: ${t.faqNumber} ${index + 1}`}>{t.down}</Button>
        <Button variant="tertiary" size="compact" onClick={() => remove(index)} className="text-danger" aria-label={`${t.remove} ${index + 1}`}>{t.remove}</Button>
      </div>
    </fieldset>)}
    <Button variant="secondary" size="compact" className="self-start" onClick={() => append({ id: crypto.randomUUID(), question: { vi: "", en: "" }, answer: { vi: "", en: "" } })}>{t.addFaq}</Button>
  </section>;
}
