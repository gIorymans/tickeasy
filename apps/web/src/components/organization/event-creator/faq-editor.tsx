"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useFieldArray, useFormContext } from "react-hook-form";
import { Button } from "@/components/ui/button";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { IconButton } from "../ui/icon-button";
import { LocalizedTextField } from "./creator-fields";
import { useCreatorCopy } from "./creator-copy";
import { useEditorReadOnly } from "./read-only-context";

/** FAQ CRUD in the content language with keyboard-accessible ordering controls. */
export function FaqEditor() {
  const t = useCreatorCopy();
  const { control } = useFormContext<EventDraftValues>();
  const { fields, append, remove, move } = useFieldArray({ control, name: "faqs", keyName: "formKey" });
  const readOnly = useEditorReadOnly();
  return <section className="flex flex-col gap-lg border-t border-border pt-2xl" aria-labelledby="faq-editor-title">
    <h2 id="faq-editor-title" className="text-headline-sm text-ink">{t.faqTitle}</h2>
    {fields.map((item, index) => <div key={item.formKey} className="flex min-w-0 flex-col gap-md">
      <LocalizedTextField path={`faqs.${index}.question`} label={`${t.question} ${index + 1}`} actions={readOnly ? undefined : <>
        <IconButton icon={ArrowUp} label={`${t.up}: ${t.faqNumber} ${index + 1}`} disabled={index === 0} onClick={() => move(index, index - 1)} />
        <IconButton icon={ArrowDown} label={`${t.down}: ${t.faqNumber} ${index + 1}`} disabled={index === fields.length - 1} onClick={() => move(index, index + 1)} />
        <IconButton icon={Trash2} tone="danger" label={`${t.remove} ${index + 1}`} onClick={() => remove(index)} />
      </>} />
      <LocalizedTextField path={`faqs.${index}.answer`} label={t.answer} multiline />
    </div>)}
    {!readOnly && <Button variant="secondary" size="compact" className="self-start" onClick={() => append({ id: crypto.randomUUID(), question: { vi: "", en: "" }, answer: { vi: "", en: "" } })}><Plus className="size-5" strokeWidth={1.75} aria-hidden="true" />{t.addFaq}</Button>}
  </section>;
}
