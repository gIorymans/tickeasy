// Gateway payload of the virtual waiting room (ticket-reservation-flow.md 1.1 and 2.1), served by
// the API Gateway itself from Redis.

/**
 * State of one queue entry:
 * - `PRE_QUEUE`: joined before the sale start; the order is drawn at random when it starts
 *   (booking-reservation-business.md 4.4)
 * - `WAITING`: still in the queue
 * - `ADMITTED`: the buyer's turn; the entry holds a queue pass for booking step 1
 * - `SOLD_OUT`: the session sold out while the buyer waited; the queue is closed
 * - `CANCELLED`: the session was cancelled; the queue is closed
 * - `EXPIRED`: the queue pass expired or was used, or the buyer left the waiting room for more
 *   than 2 minutes; joining again starts at the back
 */
export type WaitingRoomEntryStatus = "PRE_QUEUE" | "WAITING" | "ADMITTED" | "SOLD_OUT" | "CANCELLED" | "EXPIRED";

/**
 * Entry as the gateway returns it from `POST /api/v1/waiting-room-entries`,
 * `GET /api/v1/waiting-room-entries/{entryId}` and every event of `.../{entryId}/events`.
 */
export interface WaitingRoomEntryDto {
  /** Null when the session was already sold out or cancelled, so no entry was created. */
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
  /**
   * UTC ISO 8601; when the sale starts and the `PRE_QUEUE` order is drawn. Null for sessions of
   * events without their own waiting room.
   */
  saleStartAt: string | null;
  /** The event's sales are paused; nobody is admitted until they resume. */
  salesPaused: boolean;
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
  /** UTC ISO 8601; null for sessions of events without their own waiting room. */
  saleStartAt: string | null;
  salesPaused: boolean;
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
 * them at once, both overriding SigNoz alerts and the event setting; `AUTO` hands control back to
 * the event setting and the alerts.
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
  /** Whether the organizer turned the waiting room on for the session's event. */
  eventWaitingRoomEnabled: boolean;
}
