const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PREFIXES = {
  order: "ORD",
  ticket: "TK",
  refund: "RF",
  cancellation: "CN",
  refundBatch: "RB",
  transaction: "TX",
  changeRequest: "CR",
  debt: "DB",
  settlement: "STL",
  event: "EV",
  session: "SS",
  account: "USR",
  organization: "ORG",
  entry: "WR",
} as const;

export type DisplayCodeKind = keyof typeof PREFIXES;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value.trim());
}

/**
 * 32-bit FNV-1a hash over the full normalized UUID so even time-ordered UUIDv7
 * IDs created in the same millisecond produce distinct 8-character suffixes.
 */
function hashUuidToHex8(uuid: string): string {
  const normalized = uuid.trim().toLowerCase();
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).toUpperCase().padStart(8, "0");
}

/**
 * Formats a UUID into a deterministic, human-friendly business code (`ORD-XXXXXXXX`,
 * `TK-XXXXXXXX`, etc.). If the backend already provides a business code (`beCode`)
 * or the input is already a non-UUID code, it is returned as-is.
 */
export function formatDisplayCode(
  kind: DisplayCodeKind,
  value: string | null | undefined,
  beCode?: string | null,
): string {
  const preferred = beCode?.trim();
  if (preferred) return preferred;

  const trimmed = value?.trim();
  if (!trimmed) return "";
  if (!isUuid(trimmed)) return trimmed;

  return `${PREFIXES[kind]}-${hashUuidToHex8(trimmed)}`;
}
