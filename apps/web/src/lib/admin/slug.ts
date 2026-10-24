import { foldSearchTerm } from "./search-match";

/** Lower-case letters and digits in groups joined by single hyphens: "am-nhac", "hoi-thao-2026". */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const SLUG_MAX_LENGTH = 60;

/** URL slug from a Vietnamese name: "Sân khấu & Kịch" → "san-khau-kich". */
export function toSlug(text: string): string {
  return foldSearchTerm(text)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/-+$/g, "");
}
