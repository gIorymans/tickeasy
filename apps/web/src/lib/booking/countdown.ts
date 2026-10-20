/**
 * Hold countdown text, `mm:ss` with tabular figures (DESIGN.md `hold-timer`).
 * @param seconds whole seconds left, never negative
 */
export function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  return `${String(minutes).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

/** ISO 8601 duration for `<time dateTime>`, e.g. `PT9M58S`. */
export function toDurationAttribute(seconds: number): string {
  const safe = Math.max(0, seconds);
  return `PT${Math.floor(safe / 60)}M${safe % 60}S`;
}
