import { API_PATHS, isMockApiDomain, WAITING_ROOM_UPDATE_MS } from "@/config/api";
import { apiEventStream, apiRequest } from "@/lib/api/client";
import { withMockLatency } from "@/mocks/mock-utils";
import { mockGetWaitingRoomEntry, mockJoinWaitingRoom } from "@/mocks/waiting-room.mock";
import type { WaitingRoomEntry, WaitingRoomEntryDto } from "@/types/waiting-room";

const JSON_HEADERS = { "Content-Type": "application/json" };

/**
 * The queue is the entrance of booking step 1: the real booking context only accepts a real queue
 * pass, so the queue follows the "booking" domain switch instead of the global mock flag.
 */
const isQueueMocked = () => isMockApiDomain("booking");

function entryPath(entryId: string): string {
  return `${API_PATHS.waitingRoomEntries}/${encodeURIComponent(entryId)}`;
}

function toEntry(dto: WaitingRoomEntryDto): WaitingRoomEntry {
  const peopleAhead = dto.status === "WAITING" && dto.position ? dto.position - 1 : 0;
  return {
    id: dto.entryId,
    sessionId: dto.sessionId,
    status: dto.status,
    peopleAhead,
    peopleAheadAtJoin: peopleAhead,
    estimatedWaitSeconds: dto.estimatedWaitSeconds,
    remainingTickets: dto.remainingTickets,
    pass: dto.passId && dto.passExpiresAt ? { id: dto.passId, expiresAt: dto.passExpiresAt } : null,
  };
}

/**
 * Joins the virtual waiting room of one session: `POST /api/v1/waiting-room-entries` with
 * `{ sessionId }`. Idempotent per account and session while the entry is waiting or holds a valid
 * pass, so a second tab or a retry keeps the same place. When the room is off the entry comes back
 * `ADMITTED` at once.
 * @param params.sessionId `event_sessions` id from the URL
 * @param params.signal aborts the request
 * @throws ApiError `ERR_WAITING_ROOM_SESSION_ID_INVALID` (400), `ERR_WAITING_ROOM_UNAVAILABLE` (503)
 *   or any gateway failure
 */
export async function joinWaitingRoom(params: { sessionId: string; signal?: AbortSignal }): Promise<WaitingRoomEntry> {
  const { sessionId, signal } = params;
  const response = isQueueMocked()
    ? await withMockLatency(() => mockJoinWaitingRoom(sessionId), signal)
    : await apiRequest<WaitingRoomEntryDto>(API_PATHS.waitingRoomEntries, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ sessionId }),
        signal,
      });
  return toEntry(response.data);
}

/**
 * Current state of a queue entry: `GET /api/v1/waiting-room-entries/{entryId}`.
 * @param params.entryId id returned by `joinWaitingRoom`
 * @throws ApiError `ERR_WAITING_ROOM_ENTRY_NOT_FOUND` (404) when the place was lost,
 *   `ERR_WAITING_ROOM_UNAVAILABLE` (503) or any gateway failure
 */
export async function fetchWaitingRoomEntry(params: { entryId: string; signal?: AbortSignal }): Promise<WaitingRoomEntry> {
  const { entryId, signal } = params;
  const response = isQueueMocked()
    ? await withMockLatency(() => mockGetWaitingRoomEntry(entryId), signal)
    : await apiRequest<WaitingRoomEntryDto>(entryPath(entryId), { signal });
  return toEntry(response.data);
}

/**
 * Follows a queue entry over SSE: `GET /api/v1/waiting-room-entries/{entryId}/events`. The gateway
 * sends the current state first, then one update every `WAITING_ROOM_UPDATE_MS`, and closes the
 * stream once the entry is admitted, sold out or expired, or after its own timeout.
 * @param params.onEntry called with every update, in order
 * @param params.signal closes the stream
 * @returns once the stream is closed by the gateway
 * @throws ApiError `ERR_WAITING_ROOM_ENTRY_NOT_FOUND` (404) when the place was lost,
 *   `CLIENT_NETWORK_ERROR` when the connection drops, or any gateway failure
 */
export async function followWaitingRoomEntry(params: {
  entryId: string;
  onEntry: (entry: WaitingRoomEntry) => void;
  signal: AbortSignal;
}): Promise<void> {
  const { entryId, onEntry, signal } = params;
  if (!isQueueMocked()) {
    await apiEventStream<WaitingRoomEntryDto>(`${entryPath(entryId)}/events`, (dto) => onEntry(toEntry(dto)), signal);
    return;
  }
  // The mock gateway has no stream; it pushes at the same pace by reading the entry.
  for (;;) {
    const entry = toEntry((await withMockLatency(() => mockGetWaitingRoomEntry(entryId), signal)).data);
    onEntry(entry);
    if (entry.status !== "WAITING") return;
    await withMockLatency(() => undefined, signal, WAITING_ROOM_UPDATE_MS);
  }
}
