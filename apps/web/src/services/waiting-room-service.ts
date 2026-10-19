import { API_PATHS, IS_MOCK_API } from "@/config/api";
import type { AppLocale } from "@/i18n/routing";
import { apiRequest } from "@/lib/api/client";
import { withMockLatency } from "@/mocks/mock-utils";
import { mockGetWaitingRoomEntry, mockJoinWaitingRoom } from "@/mocks/waiting-room.mock";
import type { WaitingRoomEntry, WaitingRoomEntryDto } from "@/types/waiting-room";

const JSON_HEADERS = { "Content-Type": "application/json" };

function toEntry(dto: WaitingRoomEntryDto, locale: AppLocale): WaitingRoomEntry {
  return {
    id: dto.id,
    status: dto.status,
    peopleAhead: dto.people_ahead,
    peopleAheadAtJoin: dto.people_ahead_at_join,
    estimatedWaitSeconds: dto.estimated_wait_seconds,
    event: { slug: dto.event.slug, name: dto.event.name[locale] },
    session: { id: dto.session.id, startsAt: dto.session.starts_at },
  };
}

/**
 * Joins the virtual waiting room of one session. Assumed gateway contract:
 * `POST /api/v1/waiting-room-entries` with `{ session_id }`, idempotent while the account is
 * still waiting for that session, so a second tab or a retry keeps the same place.
 * @param params.sessionId `event_sessions` id from the URL
 * @param params.signal aborts the request
 * @throws ApiError `CATALOG_SESSION_NOT_FOUND` (404) or any gateway failure
 */
export async function joinWaitingRoom(params: {
  sessionId: string;
  locale: AppLocale;
  signal?: AbortSignal;
}): Promise<WaitingRoomEntry> {
  const { sessionId, locale, signal } = params;
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockJoinWaitingRoom(sessionId), signal)
    : await apiRequest<WaitingRoomEntryDto>(API_PATHS.waitingRoomEntries, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ session_id: sessionId }),
        signal,
      });
  return toEntry(response.data, locale);
}

/**
 * Current position of a queue entry. Assumed gateway contract:
 * `GET /api/v1/waiting-room-entries/{entryId}`. When the entry turns `ADMITTED` the gateway
 * attaches the admission to the session cookie, so booking step 1 needs nothing from here.
 * @param params.entryId id returned by `joinWaitingRoom`
 * @throws ApiError `GATEWAY_QUEUE_ENTRY_EXPIRED` (404) when the place was lost, or any gateway failure
 */
export async function fetchWaitingRoomEntry(params: {
  entryId: string;
  locale: AppLocale;
  signal?: AbortSignal;
}): Promise<WaitingRoomEntry> {
  const { entryId, locale, signal } = params;
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockGetWaitingRoomEntry(entryId), signal)
    : await apiRequest<WaitingRoomEntryDto>(
        `${API_PATHS.waitingRoomEntries}/${encodeURIComponent(entryId)}`,
        { signal },
      );
  return toEntry(response.data, locale);
}
