import type { LocalizedTextDto } from "./catalog";

// Assumed gateway payload of the virtual waiting room. The architecture only states that the
// API Gateway queues buyers in Redis and hands out an admission before booking
// (system-architecture.md); the contract below is not described in docs/03-architecture yet.

/**
 * State of one queue entry:
 * - `WAITING`: still in the queue
 * - `ADMITTED`: the buyer's turn; the gateway has attached the admission to the session cookie
 * - `SOLD_OUT`: the session sold out while the buyer waited
 * - `SALE_PAUSED`: the organizer paused sales while the buyer waited (event-management 3.1)
 */
export type WaitingRoomEntryStatus = "WAITING" | "ADMITTED" | "SOLD_OUT" | "SALE_PAUSED";

export interface WaitingRoomEntryDto {
  id: string;
  status: WaitingRoomEntryStatus;
  /** Buyers ahead in the queue; 0 once the entry left the `WAITING` state. */
  people_ahead: number;
  /** Buyers ahead when the entry was created, used for the progress bar. */
  people_ahead_at_join: number;
  /** Null while the gateway has no admission rate to estimate from. */
  estimated_wait_seconds: number | null;
  /** UTC ISO 8601. */
  joined_at: string;
  event: { id: string; slug: string; name: LocalizedTextDto };
  session: { id: string; starts_at: string };
}

/** Queue entry localized for the current UI language. */
export interface WaitingRoomEntry {
  id: string;
  status: WaitingRoomEntryStatus;
  peopleAhead: number;
  peopleAheadAtJoin: number;
  estimatedWaitSeconds: number | null;
  event: { slug: string; name: string };
  session: { id: string; startsAt: string };
}
