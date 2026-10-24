import type { BroadcastValues } from "@/types/org-broadcast";

const GSM_BASIC = new Set(Array.from("@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"));
const GSM_EXTENDED = new Set(Array.from("\f^{}\\[~]|€"));

/** Count GSM extension septets or UTF-16 units, including concatenation overhead. */
export function smsMetrics(content: string) {
  const characters = Array.from(content);
  const unicode = characters.some((character) => !GSM_BASIC.has(character) && !GSM_EXTENDED.has(character));
  const units = unicode ? content.length : characters.reduce((count, character) => count + (GSM_EXTENDED.has(character) ? 2 : 1), 0);
  const single = unicode ? 70 : 160;
  const multipart = unicode ? 67 : 153;
  let segments = units === 0 ? 0 : 1;
  if (units > single) {
    let used = 0;
    // A surrogate pair or GSM escape pair must stay together inside a segment.
    for (const character of characters) {
      const cost = unicode ? character.length : GSM_EXTENDED.has(character) ? 2 : 1;
      if (used + cost > multipart) { segments += 1; used = 0; }
      used += cost;
    }
  }
  return { characters: characters.length, units, unicode, segments };
}

/** Shared UI and mock validation; scheduled instants must remain in the future at submission. */
export function broadcastIssues(values: BroadcastValues, scheduled: boolean, sessions: string[]) {
  return {
    title: !values.title.trim() || values.title.trim().length > 255,
    content: !values.content.trim(),
    scope: values.session_id !== null && !sessions.includes(values.session_id),
    schedule: scheduled && (!values.scheduled_at || !Number.isFinite(Date.parse(values.scheduled_at)) || Date.parse(values.scheduled_at) <= Date.now()),
  };
}
