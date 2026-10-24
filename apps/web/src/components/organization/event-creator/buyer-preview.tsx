"use client";

import { EventPoster } from "@/components/events/event-poster";
import { EventDescription, EventRules } from "@/components/event-detail/event-text-sections";
import { EventFaqs } from "@/components/event-detail/event-faqs";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { useCreatorCopy } from "./creator-copy";
import { SessionsPreview } from "./sessions-preview";
import { useSessionsCopy } from "./sessions-copy";
import { TicketingPreview } from "./ticketing-preview";

/** Uses the buyer's real poster/content components, without inventing sessions or prices. */
export function BuyerPreview({ values, lang, categoryName, cityName, policyPreview }: {
  values: EventDraftValues; lang: "vi" | "en"; categoryName: string; cityName: string; policyPreview?: React.ReactNode;
}) {
  const t = useCreatorCopy();
  const sessionsCopy = useSessionsCopy();
  return <div className="flex min-w-0 flex-col gap-xl bg-surface">
    <EventPoster bannerUrl={values.bannerUrl} categoryName={categoryName} sizes="(min-width: 1024px) 384px, 100vw" />
    <div className="flex min-w-0 flex-col gap-xl px-lg pb-xl">
      <div className="flex flex-col gap-sm"><h2 lang={lang} className="text-headline-md break-words">{values.name[lang] || t.previewEmpty}</h2>
        <p lang={lang} className="text-body-sm break-words text-ink-subtle">{values.venue.name[lang] || t.previewVenue}{cityName && ` · ${cityName}`}</p>
        {values.venue.address[lang] && <p lang={lang} className="text-body-sm break-words text-ink-subtle">{values.venue.address[lang]}</p>}
      </div>
      <SessionsPreview sessions={values.sessions} />
      {values.ticketing.ticketClasses.length > 0 ? <TicketingPreview value={values.ticketing} lang={lang} /> : <p className="border-y border-border py-lg text-body-sm text-ink-subtle">{values.sessions.length > 0 ? sessionsCopy.previewHint : t.previewHint}</p>}
      {policyPreview}
      <div lang={lang} className="flex min-w-0 flex-col gap-xl"><EventDescription html={values.description[lang]} /><EventRules rules={values.rules.map((rule) => rule.text[lang]).filter((text) => text.trim()).join("\n")} />
        <EventFaqs faqs={values.faqs.filter((faq) => faq.question[lang].trim() && faq.answer[lang].trim()).map((faq) => ({ question: faq.question[lang], answer: faq.answer[lang] }))} />
      </div>
    </div>
  </div>;
}
