/** A `[start, end)` slice of the original text that matches the search term. */
export interface MatchRange {
  start: number;
  end: number;
}

/**
 * Folds one character for matching: lower case, no Vietnamese tone or vowel marks, "đ" as "d".
 * Kept per character so positions in the folded text map back to the original text.
 */
function foldChar(char: string): string {
  return char
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase();
}

/**
 * Folds text so "Sân Khấu" matches "san khau" and "ĐÀ NẴNG" matches "da nang".
 * @returns the folded text and, for each folded character, the index of its source character
 */
function foldWithIndex(text: string): { folded: string; sourceIndex: number[] } {
  let folded = "";
  const sourceIndex: number[] = [];
  Array.from(text).reduce((offset, char) => {
    const piece = foldChar(char);
    folded += piece;
    for (let i = 0; i < piece.length; i += 1) sourceIndex.push(offset);
    return offset + char.length;
  }, 0);
  return { folded, sourceIndex };
}

/** Folded form of a search term, trimmed and with inner spaces collapsed. */
export function foldSearchTerm(term: string): string {
  return foldWithIndex(term.trim().replace(/\s+/g, " ")).folded;
}

/** True when `text` contains `term`, ignoring case and Vietnamese marks. */
export function matchesSearchTerm(text: string | null, term: string): boolean {
  const foldedTerm = foldSearchTerm(term);
  if (!text || !foldedTerm) return false;
  return foldWithIndex(text).folded.includes(foldedTerm);
}

/**
 * Every non-overlapping occurrence of `term` in `text`, ignoring case and Vietnamese marks.
 * @returns ranges in `text` coordinates, in reading order
 */
export function findMatchRanges(text: string, term: string): MatchRange[] {
  const foldedTerm = foldSearchTerm(term);
  if (!foldedTerm) return [];
  const { folded, sourceIndex } = foldWithIndex(text);
  const ranges: MatchRange[] = [];
  let from = folded.indexOf(foldedTerm);
  while (from !== -1) {
    const last = from + foldedTerm.length - 1;
    const lastSource = sourceIndex[last];
    const lastChar = text.codePointAt(lastSource) ?? 0;
    ranges.push({ start: sourceIndex[from], end: lastSource + (lastChar > 0xffff ? 2 : 1) });
    from = folded.indexOf(foldedTerm, from + foldedTerm.length);
  }
  return ranges;
}
