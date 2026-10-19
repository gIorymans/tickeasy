import { Fragment } from "react";
import { findMatchRanges } from "@/lib/admin/search-match";

/**
 * Text with every part matching the search term marked with `marker-text`, one of the three
 * allowed uses of the highlighter colour (ADMIN_DESIGN.md Overview).
 */
export function AdminHighlightedText({ text, term }: { text: string; term: string }) {
  const ranges = findMatchRanges(text, term);
  if (ranges.length === 0) return text;

  const parts: { text: string; isMatch: boolean }[] = [];
  let cursor = 0;
  for (const range of ranges) {
    if (range.start > cursor) parts.push({ text: text.slice(cursor, range.start), isMatch: false });
    parts.push({ text: text.slice(range.start, range.end), isMatch: true });
    cursor = range.end;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor), isMatch: false });

  return (
    <>
      {parts.map((part, index) =>
        part.isMatch ? (
          <mark key={index} className="rounded-admin-sm bg-admin-marker text-admin-on-marker">
            {part.text}
          </mark>
        ) : (
          <Fragment key={index}>{part.text}</Fragment>
        ),
      )}
    </>
  );
}
