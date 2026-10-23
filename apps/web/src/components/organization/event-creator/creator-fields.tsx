"use client";

import { useState } from "react";
import { useFormContext, useWatch, type FieldPath } from "react-hook-form";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { cn } from "@/lib/cn";
import { useCreatorCopy } from "./creator-copy";
import { Button } from "@/components/ui/button";
import { Languages } from "lucide-react";

export const CREATOR_INPUT = "min-h-tap-min w-full rounded-sm border border-border-strong bg-surface px-md py-sm text-body-md text-ink disabled:bg-neutral";

/** Adjacent language fields keep short translations visible together. */
export function BilingualTextField({ path, label, multiline = false, reviewFlag }: {
  path: "name" | "venue.name" | "venue.address" | `rules.${number}.text` | `faqs.${number}.question` | `faqs.${number}.answer` | `ticketing.ticketClasses.${number}.name`;
  label: string; multiline?: boolean; reviewFlag?: string;
}) {
  const t = useCreatorCopy();
  return <div className="flex min-w-0 flex-col gap-sm">
    <div className="grid min-w-0 gap-lg sm:grid-cols-2">{(["vi", "en"] as const).map((lang) => <CreatorTextField key={lang} path={`${path}.${lang}`} label={`${label} · ${t[lang]}`} lang={lang} multiline={multiline} reviewFlag={reviewFlag} />)}</div>
    <TranslationPlaceholder label={label} />
  </div>;
}

/** Translation is deliberately unavailable until the translation service exists. */
export function TranslationPlaceholder({ label }: { label: string }) {
  const t = useCreatorCopy();
  return <div className="flex flex-wrap items-center gap-sm"><Button variant="tertiary" size="compact" disabled aria-label={`${t.translate}: ${label}`}><Languages className="size-5" strokeWidth={1.75} aria-hidden="true" />{t.translate}</Button><span className="text-body-sm text-ink-subtle">{t.translateSoon}</span></div>;
}

/** Persistent label and semantic control, shared by bilingual event and FAQ fields. */
export function CreatorTextField({ path, label, multiline = false, hint, lang, maxLength, reviewFlag }: {
  path: FieldPath<EventDraftValues>; label: string; multiline?: boolean; hint?: string; lang?: string; maxLength?: number; reviewFlag?: string;
}) {
  const { register, control } = useFormContext<EventDraftValues>();
  const t = useCreatorCopy();
  const [touched, setTouched] = useState(false);
  const value = useWatch({ control, name: path });
  const invalid = touched && typeof value === "string" && !value.trim();
  const id = `draft-${path}`;
  const registration = register(path);
  const props = { id, ...registration, onBlur: (event: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => { void registration.onBlur(event); setTouched(true); }, lang, maxLength,
    "aria-invalid": invalid || undefined, "aria-describedby": [hint ? `${id}-hint` : "", invalid ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined,
    className: cn(CREATOR_INPUT, multiline && "min-h-[128px] resize-y", invalid && "border-danger") };
  return <div className="flex min-w-0 flex-col gap-sm">
    <label htmlFor={id} className="flex flex-wrap items-center gap-sm text-label-md text-ink">{label}{reviewFlag && <span className="rounded-sm bg-info-surface p-xs text-label-sm text-info">{reviewFlag}</span>}</label>
    {multiline ? <textarea {...props} rows={4} /> : <input {...props} type="text" />}
    {hint && <p id={`${id}-hint`} className="text-body-sm text-ink-subtle">{hint}</p>}
    {invalid && <p id={`${id}-error`} className="text-body-sm text-danger">{t.required} {label.toLocaleLowerCase()}.</p>}
  </div>;
}
