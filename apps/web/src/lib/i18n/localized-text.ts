/** Language an organizer writes event content in; the other one is an optional translation. */
export type ContentLocale = "vi" | "en";

/** Organizer-written text as the catalog returns it: a missing translation may be null or blank. */
export type LocalizedTextLike = { vi?: string | null; en?: string | null } | null | undefined;

export const otherLocale = (locale: ContentLocale): ContentLocale => (locale === "vi" ? "en" : "vi");

/**
 * The text in the reader's language, or in the other language when it was never translated.
 * `lang` is the language actually shown, so callers can set the `lang` attribute and say the content is
 * shown as written.
 */
export function pickLocalized(text: LocalizedTextLike, locale: ContentLocale): { text: string; lang: ContentLocale; isFallback: boolean } {
  const wanted = text?.[locale]?.trim();
  if (wanted) return { text: text![locale]!, lang: locale, isFallback: false };
  const other = otherLocale(locale);
  const fallback = text?.[other]?.trim();
  return fallback ? { text: text![other]!, lang: other, isFallback: true } : { text: "", lang: locale, isFallback: false };
}

/** Shorthand of {@link pickLocalized} when only the string matters. */
export const localized = (text: LocalizedTextLike, locale: ContentLocale): string => pickLocalized(text, locale).text;

/** Form-friendly copy where a missing variant is an empty string. */
export const toEditableText = (text: LocalizedTextLike): { vi: string; en: string } => ({ vi: text?.vi ?? "", en: text?.en ?? "" });

/** Request form: an untranslated variant is null, and text with no variant at all is null. */
export function toTextBody(text: { vi: string; en: string }): { vi: string | null; en: string | null } | null {
  const vi = text.vi.trim() || null;
  const en = text.en.trim() || null;
  return vi || en ? { vi, en } : null;
}
