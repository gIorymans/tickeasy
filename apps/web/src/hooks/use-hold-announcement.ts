"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { HOLD_ANNOUNCE_MARKS_MS } from "@/config/api";

/** Tightest announce mark (in seconds) the countdown has reached, or null before the first. */
function reachedMark(secondsLeft: number): number | null {
  const reached = HOLD_ANNOUNCE_MARKS_MS.map((ms) => ms / 1_000).filter((mark) => secondsLeft <= mark);
  return reached.length > 0 ? Math.min(...reached) : null;
}

/**
 * Text for the hold timer's live region: read when the countdown crosses 5 minutes and 1 minute,
 * never every second (DESIGN.md Accessibility). A mark already passed when the timer first shows
 * (e.g. after a reload) is not read again.
 * @param secondsLeft whole seconds left on the hold
 */
export function useHoldAnnouncement(secondsLeft: number): string {
  const t = useTranslations("Booking.timer");
  const mark = reachedMark(secondsLeft);
  const [lastMark, setLastMark] = useState(mark);
  const [text, setText] = useState("");

  if (mark !== lastMark) {
    // State adjusted during render: the next render sees the stored mark and stops here.
    setLastMark(mark);
    if (mark !== null && (lastMark === null || mark < lastMark)) {
      setText(t("announce", { minutes: Math.round(mark / 60) }));
    }
  }
  return text;
}
