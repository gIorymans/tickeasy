"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Languages, LoaderCircle } from "lucide-react";
import { Controller, useFormContext, type Path } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { htmlToPlainText } from "@/lib/format/html-text";
import { otherLocale, type ContentLocale } from "@/lib/i18n/localized-text";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { CreatorTextField } from "./creator-fields";
import { useCreatorCopy } from "./creator-copy";
import { useReviewCopy } from "./review-copy";
import { RichTextEditor } from "./rich-text-editor";
import { useTicketingCopy } from "./ticketing-copy";
import { translateTexts } from "@/services/translation-service";

type Bilingual = { vi: string; en: string };

/**
 * Optional translation of every organizer-written text, collected once before submitting instead of beside
 * each field. Empty entries are fine: buyers of the other language then see the original.
 */
export function TranslationEditor({ values }: { values: EventDraftValues }) {
  const t = useReviewCopy();
  const c = useCreatorCopy();
  const ticket = useTicketingCopy();
  const source = values.contentLocale;
  const target = otherLocale(source);
  const plainOf = (value: string, plain: boolean) => (plain ? htmlToPlainText(value) : value).trim();
  const has = (text: Bilingual, plain = false) => !!plainOf(text[source], plain);
  // A copy of the original (Goong fills both languages with the same text) is not a translation.
  const translated = (text: Bilingual, plain = false) => !!plainOf(text[target], plain) && plainOf(text[target], plain) !== plainOf(text[source], plain);
  const entries: { path: string; text: Bilingual; plain?: boolean }[] = [
    { path: "name", text: values.name }, { path: "description", text: values.description, plain: true },
    { path: "venue.name", text: values.venue.name }, { path: "venue.address", text: values.venue.address }, { path: "venue.cityName", text: values.venue.cityName },
    ...values.rules.map((rule, index) => ({ path: `rules.${index}.text`, text: rule.text })),
    ...values.faqs.flatMap((faq, index) => [{ path: `faqs.${index}.question`, text: faq.question }, { path: `faqs.${index}.answer`, text: faq.answer }]),
    ...values.ticketing.ticketClasses.map((item, index) => ({ path: `ticketing.ticketClasses.${index}.name`, text: item.name })),
  ].filter((entry) => has(entry.text, entry.plain));
  const done = entries.filter((entry) => translated(entry.text, entry.plain)).length;
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"idle" | "translating" | "failed">("idle");
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(new Set());
  const reveal = useRef<number | undefined>(undefined);
  const { setValue } = useFormContext<EventDraftValues>();
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => { controller.current?.abort(); window.clearTimeout(reveal.current); }, []);

  /** Fills only empty or copied entries, so text the organizer wrote themself is never overwritten. */
  const run = async () => {
    const todo = entries.filter((entry) => !translated(entry.text, entry.plain));
    if (todo.length === 0) return;
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setState("translating"); setRevealed(new Set()); setPending(new Set(todo.map((entry) => entry.path)));
    try {
      const texts = await translateTexts(todo.map((entry) => ({ text: entry.text[source], html: entry.plain })), source, target, current.signal);
      if (current.signal.aborted) return;
      todo.forEach((entry, index) => setValue(`${entry.path}.${target}` as Path<EventDraftValues>, texts[index] as never, { shouldDirty: true }));
      setState("idle"); setPending(new Set()); setRevealed(new Set(todo.map((entry) => entry.path)));
      window.clearTimeout(reveal.current);
      reveal.current = window.setTimeout(() => setRevealed(new Set()), 1400);
    } catch {
      if (!current.signal.aborted) { setState("failed"); setPending(new Set()); }
    }
  };
  const toggle = (checked: boolean) => {
    setOpen(checked);
    if (checked) void run(); else { controller.current?.abort(); setState("idle"); setPending(new Set()); }
  };
  const busy = state === "translating";

  return <section className="flex min-w-0 flex-col gap-lg border-t border-border pt-xl" aria-labelledby="translation-title">
    {/* Advanced and optional: off until the organizer ticks it; ticking opens the translation fields. */}
    <div className="flex flex-wrap items-center justify-between gap-md">
      <h3 id="translation-title" className="text-headline-sm">
        <label className="flex min-h-tap-min cursor-pointer items-center gap-sm">
          <span className="relative flex size-5 shrink-0">
            <input type="checkbox" checked={open} onChange={(event) => toggle(event.target.checked)} aria-controls="translation-panel" className="peer size-5 cursor-pointer appearance-none rounded-full border-2 border-border-strong transition-colors checked:border-ink checked:bg-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-info" />
            <Check className="pointer-events-none absolute inset-0 m-auto size-3 text-on-ink opacity-0 peer-checked:opacity-100" strokeWidth={2.5} aria-hidden="true" />
          </span>
          {target === "en" ? t.translationTitleEn : t.translationTitleVi}
        </label>
      </h3>
      <span className="text-body-sm tabular-nums text-ink-muted">{done}/{entries.length} {t.translatedCount}</span>
    </div>
    {!open && <p className="text-body-sm text-ink-muted">{t.translationIntro}</p>}
    {open && <div id="translation-panel" className="flex min-w-0 flex-col gap-xl">
      <div className="flex flex-col gap-sm">
        <p className="text-body-sm text-ink-muted">{t.translationIntro}</p>
        <div className="flex flex-wrap items-center gap-sm" aria-live="polite"><Button variant="tertiary" size="compact" disabled={busy} aria-busy={busy} onClick={() => void run()}>{busy ? <LoaderCircle className="size-5 motion-safe:animate-spin" strokeWidth={1.75} aria-hidden="true" /> : <Languages className="size-5" strokeWidth={1.75} aria-hidden="true" />}{busy ? c.translating : c.translate}</Button>{state === "failed" && <span role="alert" className="text-body-sm text-danger">{c.translateFailed}</span>}</div>
        {busy && <div aria-hidden="true" className="h-0.5 w-full overflow-hidden rounded-full bg-border"><div className="h-full w-1/3 rounded-full bg-ink motion-safe:animate-translate-progress" /></div>}
      </div>
      <Row path="name" original={values.name[source]} source={source} pending={pending} revealed={revealed}><CreatorTextField path={`name.${target}`} label={c.labels.name} lang={target} optional /></Row>
      {has(values.description, true) && <Row path="description" original={htmlToPlainText(values.description[source])} source={source} pending={pending} revealed={revealed}><DescriptionTranslation target={target} label={c.labels.description} /></Row>}
      <Row path="venue.name" original={values.venue.name[source]} source={source} pending={pending} revealed={revealed}><CreatorTextField path={`venue.name.${target}`} label={c.labels.venueName} lang={target} optional /></Row>
      <Row path="venue.address" original={values.venue.address[source]} source={source} pending={pending} revealed={revealed}><CreatorTextField path={`venue.address.${target}`} label={c.labels.address} lang={target} optional /></Row>
      {values.rules.map((rule, index) => has(rule.text) && <Row key={rule.id} path={`rules.${index}.text`} original={rule.text[source]} source={source} pending={pending} revealed={revealed}><CreatorTextField path={`rules.${index}.text.${target}`} label={`${c.ruleNumber} ${index + 1}`} lang={target} multiline optional /></Row>)}
      {values.faqs.map((faq, index) => <div key={faq.id} className="flex min-w-0 flex-col gap-xl">
        {has(faq.question) && <Row path={`faqs.${index}.question`} original={faq.question[source]} source={source} pending={pending} revealed={revealed}><CreatorTextField path={`faqs.${index}.question.${target}`} label={`${c.question} ${index + 1}`} lang={target} optional /></Row>}
        {has(faq.answer) && <Row path={`faqs.${index}.answer`} original={faq.answer[source]} source={source} pending={pending} revealed={revealed}><CreatorTextField path={`faqs.${index}.answer.${target}`} label={`${c.answer} ${index + 1}`} lang={target} multiline optional /></Row>}
      </div>)}
      {values.ticketing.ticketClasses.map((item, index) => has(item.name) && <Row key={item.id} path={`ticketing.ticketClasses.${index}.name`} original={item.name[source]} source={source} pending={pending} revealed={revealed}><CreatorTextField path={`ticketing.ticketClasses.${index}.name.${target}`} label={`${ticket.name} ${index + 1}`} lang={target} optional /></Row>)}
    </div>}
  </section>;
}

/** Original above its translation, so the organizer never has to switch steps to compare. */
function Row({ path, original, source, pending, revealed, children }: { path: string; original: string; source: ContentLocale; pending: ReadonlySet<string>; revealed: ReadonlySet<string>; children: ReactNode }) {
  const t = useReviewCopy();
  if (!original.trim()) return null;
  const waiting = pending.has(path);
  return <div className={cn("relative flex min-w-0 flex-col gap-xs rounded-md", revealed.has(path) && "motion-safe:animate-translate-reveal")} aria-busy={waiting || undefined}>
    <p className="line-clamp-3 whitespace-pre-line break-words text-body-sm text-ink-muted"><span className="text-label-sm text-ink-subtle">{t.original}: </span><span lang={source}>{original}</span></p>
    {/* The overlay is scoped to the field itself, below its label, so the original text above never gets covered. */}
    <div className="relative min-w-0">
      {children}
      {waiting && <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 top-7 rounded-md bg-linear-to-r from-border/40 via-border/90 to-border/40 bg-[length:200%_100%] motion-safe:animate-translate-shimmer" />}
    </div>
  </div>;
}

function DescriptionTranslation({ target, label }: { target: ContentLocale; label: string }) {
  const { control } = useFormContext<EventDraftValues>();
  return <Controller control={control} name={`description.${target}`} render={({ field }) => <RichTextEditor value={field.value} onChange={field.onChange} lang={target} id={`draft-description.${target}`} label={label} />} />;
}
