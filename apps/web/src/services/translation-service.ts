import type { ContentLocale } from "@/lib/i18n/localized-text";

export interface TranslationItem { text: string; html?: boolean }

/** Translates texts through the same-origin route; the Google key never reaches the browser. */
export async function translateTexts(items: TranslationItem[], source: ContentLocale, target: ContentLocale, signal?: AbortSignal): Promise<string[]> {
  const response = await fetch("/api/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ source, target, items }),
    signal,
  });
  if (!response.ok) throw new Error(`translate ${response.status}`);
  const { texts } = (await response.json()) as { texts: string[] };
  if (!Array.isArray(texts) || texts.length !== items.length) throw new Error("translate shape");
  return texts;
}
