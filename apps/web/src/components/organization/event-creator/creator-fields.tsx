"use client";

import { useState, type ReactNode } from "react";
import { useFormContext, useWatch, type FieldPath } from "react-hook-form";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { cn } from "@/lib/cn";
import { useCreatorCopy } from "./creator-copy";
import { useEditorReadOnly } from "./read-only-context";
import { otherLocale, type ContentLocale } from "@/lib/i18n/localized-text";

export const CREATOR_INPUT = "min-h-tap-min w-full rounded-sm border border-border-strong bg-surface px-md py-sm text-body-md text-ink disabled:bg-neutral";

type LocalizedPath = "name" | "venue.name" | "venue.address" | `rules.${number}.text` | `faqs.${number}.question` | `faqs.${number}.answer` | `ticketing.ticketClasses.${number}.name`;

/** Language the organizer writes this event in; the other language is an optional translation. */
export function useContentLocale(): ContentLocale {
  const { control } = useFormContext<EventDraftValues>();
  return useWatch({ control, name: "contentLocale" }) ?? "vi";
}

/**
 * One field in the event's content language. With `withTranslation`, the optional translation sits in a
 * collapsed disclosure below it (screens without a review step); the creator collects translations at review.
 */
export function LocalizedTextField({ path, label, multiline = false, reviewFlag, withTranslation = false, actions }: {
  path: LocalizedPath; label: string; multiline?: boolean; reviewFlag?: string; withTranslation?: boolean; actions?: ReactNode;
}) {
  const lang = useContentLocale();
  return <div className="flex min-w-0 flex-col gap-sm">
    <CreatorTextField path={`${path}.${lang}`} label={label} lang={lang} multiline={multiline} reviewFlag={reviewFlag} actions={actions} />
    {withTranslation && <TranslationDisclosure path={path} label={label} multiline={multiline} />}
  </div>;
}

function TranslationDisclosure({ path, label, multiline }: { path: LocalizedPath; label: string; multiline: boolean }) {
  const t = useCreatorCopy();
  const other = otherLocale(useContentLocale());
  const { getValues } = useFormContext<EventDraftValues>();
  // Open when a translation already exists, so it is never hidden from the person editing it.
  const [initiallyOpen] = useState(() => !!String(getValues(`${path}.${other}`) ?? "").trim());
  return <details open={initiallyOpen} className="group min-w-0">
    <summary className="inline-flex min-h-tap-min cursor-pointer items-center text-label-md text-ink-muted underline underline-offset-4">{other === "en" ? t.translationEn : t.translationVi} {t.optional}</summary>
    <div className="pt-sm"><CreatorTextField path={`${path}.${other}`} label={`${label} · ${t[other]}`} lang={other} multiline={multiline} optional /></div>
  </details>;
}

/** Persistent label and semantic control, shared by event content, FAQ and translation fields. */
export function CreatorTextField({ path, label, multiline = false, hint, lang, maxLength, reviewFlag, optional = false, actions }: {
  path: FieldPath<EventDraftValues>; label: string; multiline?: boolean; hint?: string; lang?: string; maxLength?: number; reviewFlag?: string; optional?: boolean;
  /** Item controls (move, delete) shown on the label row, so a list item needs no separate header. */
  actions?: ReactNode;
}) {
  const { register, control } = useFormContext<EventDraftValues>();
  const t = useCreatorCopy();
  const readOnly = useEditorReadOnly();
  const [touched, setTouched] = useState(false);
  const value = useWatch({ control, name: path });
  const invalid = !optional && touched && typeof value === "string" && !value.trim();
  const id = `draft-${path}`;
  const registration = register(path);
  const props = { id, ...registration, onBlur: (event: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => { void registration.onBlur(event); setTouched(true); }, lang, maxLength,
    "aria-invalid": invalid || undefined, "aria-describedby": [hint ? `${id}-hint` : "", invalid ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined,
    className: cn(CREATOR_INPUT, multiline && "min-h-[128px] resize-y", invalid && "border-danger") };
  return <div className="flex min-w-0 flex-col gap-sm">
    <div className="flex items-end justify-between gap-sm"><label htmlFor={id} className="flex flex-wrap items-center gap-sm text-label-md text-ink">{label}{reviewFlag && !readOnly && <span className="rounded-sm bg-info-surface p-xs text-label-sm text-info">{reviewFlag}</span>}</label>{actions && <div className="-mb-sm flex">{actions}</div>}</div>
    {multiline ? <textarea {...props} rows={4} /> : <input {...props} type="text" />}
    {hint && <p id={`${id}-hint`} className="text-body-sm text-ink-subtle">{hint}</p>}
    {invalid && <p id={`${id}-error`} className="text-body-sm text-danger">{t.required} {label.toLocaleLowerCase()}.</p>}
  </div>;
}
