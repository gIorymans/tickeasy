import type { AppLocale } from "@/i18n/routing";

/** One block inside a section. Paragraphs are numbered by the renderer (1.1, 1.2, ...). */
export type LegalBlock =
  | { type: "p"; text: string }
  | { type: "list"; items: string[] }
  | { type: "table"; head: string[]; rows: string[][]; caption?: string }
  | { type: "note"; text: string };

export interface LegalSection {
  /** Anchor id, also used by the table of contents. */
  id: string;
  title: string;
  blocks: LegalBlock[];
}

export interface LegalDocument {
  /** Short reference printed in the header, e.g. "TKE-TOS". */
  code: string;
  title: string;
  /** Same value the sign-up sends as `termsVersion`; bump it together with any change of wording. */
  version: string;
  /** Date of the last wording change, shown as written. */
  updated: string;
  summary: string;
  sections: LegalSection[];
}

export type LegalContent = Record<AppLocale, LegalDocument>;

export type LegalSlug = "terms" | "privacy" | "refund";
