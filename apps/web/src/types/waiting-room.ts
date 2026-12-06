// Gateway payload of the virtual waiting room (ticket-reservation-flow.md 1.1 and 2.1), served by
// the API Gateway itself from Redis.

/**
 * State of one queue entry:
 * - `WAITING`: still in the queue
 * - `ADMITTED`: the buyer's turn; the entry holds a queue pass for booking step 1
 * - `SOLD_OUT`: the session sold out while the buyer waited; the queue is closed
 * - `EXPIRED`: the queue pass expired or was used; joining again starts at the back
 * - `SALE_PAUSED`: the organizer paused sales while the buyer waited (event-management 3.1); not
 *   sent by the gateway yet
 */
export type WaitingRoomEntryStatus = "WAITING" | "ADMITTED" | "SOLD_OUT" | "EXPIRED" | "SALE_PAUSED";

/**
 * Entry as the gateway returns it from `POST /api/v1/waiting-room-entries`,
 * `GET /api/v1/waiting-room-entries/{entryId}` and every event of `.../{entryId}/events`.
 */
export interface WaitingRoomEntryDto {
  /** Null when the session was already sold out, so no entry was created. */
  entryId: string | null;
  sessionId: string;
  status: WaitingRoomEntryStatus;
  /** 1-based place in the queue while `WAITING`, otherwise null. */
  position: number | null;
  /** Null when the entry is not waiting. */
  estimatedWaitSeconds: number | null;
  /** Null until Booking publishes the session inventory. */
  remainingTickets: number | null;
  /** Queue pass sent as `X-Queue-Pass` when holding tickets; set only while `ADMITTED`. */
  passId: string | null;
  /** UTC ISO 8601. */
  passExpiresAt: string | null;
}

/** Queue pass that lets the buyer hold tickets once admitted. */
export interface QueuePass {
  id: string;
  /** UTC ISO 8601. */
  expiresAt: string;
}

/** Queue entry as the waiting room screen uses it. */
export interface WaitingRoomEntry {
  id: string | null;
  sessionId: string;
  status: WaitingRoomEntryStatus;
  /** Buyers ahead in the queue; 0 once the entry left the `WAITING` state. */
  peopleAhead: number;
  /** Buyers ahead when this tab first saw the entry, used for the progress bar. */
  peopleAheadAtJoin: number;
  estimatedWaitSeconds: number | null;
  remainingTickets: number | null;
  pass: QueuePass | null;
}

/** Event and session the buyer is queueing for, shown above the position. */
export interface WaitingRoomEvent {
  slug: string;
  name: string;
  categoryName: string;
  /** Empty when the event has no banner. */
  bannerUrl: string;
  /** UTC ISO 8601. */
  saleStartAt: string;
  /** UTC ISO 8601; null when the session is no longer listed on the event. */
  sessionStartsAt: string | null;
}

/**
 * Admin command for the waiting room of one session (`POST /api/v1/admin/waiting-room/sessions/{id}/toggle`):
 * `ON` queues new buyers unless the queue is empty and the current batch has room, `OFF` admits
 * them at once, both overriding SigNoz alerts; `AUTO` hands control back to the alerts.
 */
export type WaitingRoomMode = "AUTO" | "ON" | "OFF";

/** Waiting room state of one session as the gateway returns it after a command. */
export interface WaitingRoomSessionDto {
  sessionId: string;
  mode: WaitingRoomMode;
  /** Whether new buyers are queued right now rather than admitted at once. */
  enabled: boolean;
  queueLength: number;
  activeSessionAlerts: number;
  activeGlobalAlerts: number;
  /** Null until Booking publishes the session inventory. */
  remainingTickets: number | null;
}
