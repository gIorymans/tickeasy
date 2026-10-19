import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { DetailSection } from "./detail-section";

/** Frequently asked questions as native disclosure widgets (keyboard and reader support built in). */
export function EventFaqs({ faqs }: { faqs: { question: string; answer: string }[] }) {
  const t = useTranslations("EventDetail");
  if (faqs.length === 0) return null;

  return (
    <DetailSection id="event-faqs" title={t("faqHeading")}>
      <div className="-mx-margin-mobile divide-y divide-border md:mx-0">
        {faqs.map((faq) => (
          <details key={faq.question} className="group bg-surface">
            <summary className="flex min-h-tap-min cursor-pointer list-none items-center justify-between gap-md p-lg text-label-lg text-ink [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 break-words">{faq.question}</span>
              <ChevronDown
                aria-hidden
                size={20}
                strokeWidth={1.75}
                className="shrink-0 transition-transform duration-120 ease-out group-open:rotate-180"
              />
            </summary>
            <p className="max-w-reading-max px-lg pb-lg text-body-md whitespace-pre-line text-ink-muted">
              {faq.answer}
            </p>
          </details>
        ))}
      </div>
    </DetailSection>
  );
}
