import { useTranslations } from "next-intl";
import { htmlToPlainText } from "@/lib/format/html-text";
import { DetailSection } from "./detail-section";

/**
 * Organizer description. The HTML is reduced to plain text until an HTML sanitizer is
 * added to the tech stack; injecting organizer markup unsanitized would allow XSS.
 */
export function EventDescription({ html, untranslatedLang = null }: { html: string; untranslatedLang?: "vi" | "en" | null }) {
  const t = useTranslations("EventDetail");
  const text = htmlToPlainText(html);
  if (!text) return null;

  return (
    <DetailSection id="event-description" title={t("descriptionHeading")}>
      {untranslatedLang && <p className="text-body-sm text-ink-subtle">{t("contentAsWritten", { language: untranslatedLang })}</p>}
      <p lang={untranslatedLang ?? undefined} className="max-w-reading-max text-body-lg break-words whitespace-pre-line text-ink">{text}</p>
    </DetailSection>
  );
}

/** Event rules written by the organizer, one rule per line. */
export function EventRules({ rules }: { rules: string }) {
  const t = useTranslations("EventDetail");
  if (!rules.trim()) return null;

  return (
    <DetailSection id="event-rules" title={t("rulesHeading")}>
      <p className="max-w-reading-max text-body-md break-words whitespace-pre-line text-ink">{rules}</p>
    </DetailSection>
  );
}
