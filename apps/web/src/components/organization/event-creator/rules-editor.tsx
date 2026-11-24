"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useFieldArray, useFormContext } from "react-hook-form";
import { Button } from "@/components/ui/button";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { IconButton } from "../ui/icon-button";
import { LocalizedTextField } from "./creator-fields";
import { useCreatorCopy } from "./creator-copy";

/** Ordered rules remain separate entries in the saved draft. */
export function RulesEditor() {
  const t = useCreatorCopy();
  const { control } = useFormContext<EventDraftValues>();
  const { fields, append, remove, move } = useFieldArray({ control, name: "rules", keyName: "formKey" });
  return <section id="draft-rules" className="flex flex-col gap-lg border-t border-border pt-2xl" aria-labelledby="rules-title">
    <div className="flex flex-col gap-xs"><h2 id="rules-title" className="text-headline-sm">{t.labels.rules}</h2></div>
    {fields.map((item, index) => <LocalizedTextField key={item.formKey} path={`rules.${index}.text`} label={`${t.ruleNumber} ${index + 1}`} multiline actions={<>
      <IconButton icon={ArrowUp} label={`${t.up}: ${t.ruleNumber} ${index + 1}`} disabled={index === 0} onClick={() => move(index, index - 1)} />
      <IconButton icon={ArrowDown} label={`${t.down}: ${t.ruleNumber} ${index + 1}`} disabled={index === fields.length - 1} onClick={() => move(index, index + 1)} />
      <IconButton icon={Trash2} tone="danger" label={`${t.removeRule} ${index + 1}`} onClick={() => remove(index)} />
    </>} />)}
    <Button variant="secondary" size="compact" className="self-start" onClick={() => append({ id: crypto.randomUUID(), text: { vi: "", en: "" } })}><Plus className="size-5" strokeWidth={1.75} aria-hidden="true" />{t.addRule}</Button>
  </section>;
}
