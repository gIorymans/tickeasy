"use client";

import { Plus } from "lucide-react";
import { useFieldArray, useFormContext } from "react-hook-form";
import { Button } from "@/components/ui/button";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { BilingualTextField } from "./creator-fields";
import { useCreatorCopy } from "./creator-copy";

/** Ordered bilingual rules remain separate entries in the saved draft. */
export function RulesEditor() {
  const t = useCreatorCopy();
  const { control } = useFormContext<EventDraftValues>();
  const { fields, append, remove, move } = useFieldArray({ control, name: "rules", keyName: "formKey" });
  return <section id="draft-rules" className="flex flex-col gap-lg border-t border-border pt-2xl" aria-labelledby="rules-title">
    <div className="flex flex-col gap-sm"><h2 id="rules-title" className="text-headline-sm">{t.labels.rules}</h2><p className="text-body-sm text-ink-subtle">{t.rulesHint}</p></div>
    {!fields.length && <p className="text-body-sm text-ink-subtle">{t.rulesEmpty}</p>}
    {fields.map((item, index) => <fieldset key={item.formKey} className="flex min-w-0 flex-col gap-md border-b border-border pb-lg">
      <legend className="mb-md text-label-md">{t.ruleNumber} {index + 1}</legend>
      <BilingualTextField path={`rules.${index}.text`} label={t.ruleContent} multiline />
      <div className="flex flex-wrap gap-sm">
        <Button variant="tertiary" size="compact" disabled={index === 0} onClick={() => move(index, index - 1)} aria-label={`${t.up}: ${t.ruleNumber} ${index + 1}`}>{t.up}</Button>
        <Button variant="tertiary" size="compact" disabled={index === fields.length - 1} onClick={() => move(index, index + 1)} aria-label={`${t.down}: ${t.ruleNumber} ${index + 1}`}>{t.down}</Button>
        <Button variant="tertiary" size="compact" onClick={() => remove(index)} className="text-danger" aria-label={`${t.removeRule} ${index + 1}`}>{t.removeRule}</Button>
      </div>
    </fieldset>)}
    <Button variant="secondary" size="compact" className="self-start" onClick={() => append({ id: crypto.randomUUID(), text: { vi: "", en: "" } })}><Plus className="size-5" strokeWidth={1.75} aria-hidden="true" />{t.addRule}</Button>
  </section>;
}
