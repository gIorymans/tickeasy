// The entry id is kept per tab (sessionStorage) so a dropped connection or a reload follows the same
// entry instead of joining again at the back of the queue. Storage can be unavailable (private
// mode, quota); the waiting room then simply joins again, which the gateway answers idempotently.

import type { QueuePass, WaitingRoomEntry } from "@/types/waiting-room";

const KEY_PREFIX = "tickeasy.waiting-room.";
const PASS_KEY_PREFIX = "tickeasy.queue-pass.";

interface StoredEntry {
  id: string;
  /** Buyers ahead when this tab first saw the entry. */
  peopleAheadAtJoin: number;
}

function read<T>(key: string): T | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Without storage the next visit joins again; nothing else depends on it.
  }
}

function remove(key: string): void {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Nothing stored when storage is unavailable.
  }
}

/**
 * Queue entry this tab is waiting with for a session.
 * @param sessionId `event_sessions` id
 * @returns the entry id, or null when none is remembered
 */
export function readWaitingRoomEntryId(sessionId: string): string | null {
  return read<StoredEntry>(`${KEY_PREFIX}${sessionId}`)?.id ?? null;
}

/** Forgets the queue entry of a session once it is admitted, closed or lost. */
export function forgetWaitingRoomEntryId(sessionId: string): void {
  remove(`${KEY_PREFIX}${sessionId}`);
}

/**
 * Keeps what a reload needs from a fresh entry: the id while it waits or waits for the sale start,
 * the queue pass once admitted. Fills `peopleAheadAtJoin` from the first time this tab saw the
 * entry, since the gateway only reports the current place.
 * @param entry entry just received from the gateway
 * @returns the entry with its progress baseline
 */
export function trackWaitingRoomEntry(entry: WaitingRoomEntry): WaitingRoomEntry {
  const key = `${KEY_PREFIX}${entry.sessionId}`;
  if ((entry.status !== "WAITING" && entry.status !== "PRE_QUEUE") || !entry.id) {
    remove(key);
    if (entry.status === "ADMITTED" && entry.pass) write(`${PASS_KEY_PREFIX}${entry.sessionId}`, entry.pass);
    return entry;
  }
  const stored = read<StoredEntry>(key);
  const peopleAheadAtJoin =
    stored?.id === entry.id ? Math.max(stored.peopleAheadAtJoin, entry.peopleAhead) : entry.peopleAhead;
  write(key, { id: entry.id, peopleAheadAtJoin } satisfies StoredEntry);
  return { ...entry, peopleAheadAtJoin };
}

/**
 * Queue pass this tab received for a session, sent as `X-Queue-Pass` when holding tickets.
 * @param sessionId `event_sessions` id
 * @returns the pass id, or null when none is held or it has expired
 */
export function readQueuePassId(sessionId: string): string | null {
  const pass = read<QueuePass>(`${PASS_KEY_PREFIX}${sessionId}`);
  if (!pass) return null;
  if (Date.parse(pass.expiresAt) <= Date.now()) {
    remove(`${PASS_KEY_PREFIX}${sessionId}`);
    return null;
  }
  return pass.id;
}

/** Forgets the queue pass of a session once the gateway has consumed it with a successful hold. */
export function forgetQueuePass(sessionId: string): void {
  remove(`${PASS_KEY_PREFIX}${sessionId}`);
}
