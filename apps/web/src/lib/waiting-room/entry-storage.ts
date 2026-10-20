// The entry id is kept per tab (sessionStorage) so a dropped connection or a reload polls the same
// entry instead of joining again at the back of the queue. Storage can be unavailable (private
// mode, quota); the waiting room then simply joins again, which the gateway answers idempotently.

const KEY_PREFIX = "tickeasy.waiting-room.";

function storageKey(sessionId: string): string {
  return `${KEY_PREFIX}${sessionId}`;
}

/**
 * Queue entry this tab is waiting with for a session.
 * @param sessionId `event_sessions` id
 * @returns the entry id, or null when none is remembered
 */
export function readWaitingRoomEntryId(sessionId: string): string | null {
  try {
    return window.sessionStorage.getItem(storageKey(sessionId));
  } catch {
    return null;
  }
}

/**
 * Remembers the queue entry of a session for this tab.
 * @param sessionId `event_sessions` id
 * @param entryId id returned when joining
 */
export function rememberWaitingRoomEntryId(sessionId: string, entryId: string): void {
  try {
    window.sessionStorage.setItem(storageKey(sessionId), entryId);
  } catch {
    // Without storage the next visit joins again; nothing else depends on it.
  }
}

/** Forgets the queue entry of a session once it is admitted, closed or lost. */
export function forgetWaitingRoomEntryId(sessionId: string): void {
  try {
    window.sessionStorage.removeItem(storageKey(sessionId));
  } catch {
    // Nothing stored when storage is unavailable.
  }
}
