import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import type { WaitingRoomEntryDto, WaitingRoomEntryStatus } from "@/types/waiting-room";
import { findMockEventSummary } from "./catalog.mock";
import { findMockSessionDetail } from "./event-detail.mock";
import { readMockCookie } from "./mock-utils";
import { assertMockSession } from "./session.mock";

// Mock of the gateway waiting room. Entries live in localStorage so they survive a reload and are
// shared by every tab, the way the gateway keeps them in Redis. The scenario is read from a cookie
// when the buyer joins (set it on /dev/mock); the position then follows the time since joining.

export const MOCK_WAITING_ROOM_COOKIE = "tickeasy_mock_waiting_room";

const ENTRIES_STORAGE_KEY = "tickeasy_mock_waiting_room_entries";

export type MockWaitingRoomScenario =
  | "queue"
  | "admitted"
  | "sold-out"
  | "sale-paused"
  | "connection-lost"
  | "lost-place"
  | "join-error";

export const MOCK_WAITING_ROOM_SCENARIOS: { scenario: MockWaitingRoomScenario; label: string }[] = [
  { scenario: "queue", label: "Hàng chờ dài: 1.284 người trước bạn, đến lượt sau khoảng 5 phút" },
  { scenario: "admitted", label: "Đến lượt sau khoảng 15 giây rồi chuyển sang bước 1 Chọn vé" },
  { scenario: "sold-out", label: "Suất diễn hết vé sau khoảng 10 giây chờ" },
  { scenario: "sale-paused", label: "Ban tổ chức tạm dừng bán sau khoảng 10 giây chờ" },
  { scenario: "connection-lost", label: "Mất kết nối từ giây thứ 5 đến giây thứ 20 rồi kết nối lại" },
  { scenario: "lost-place", label: "Tải lại trang làm mất lượt (vào hàng chờ, rồi tải lại trang)" },
  { scenario: "join-error", label: "Không vào được hàng chờ (lỗi hệ thống)" },
];

/** Mock event that uses the waiting room. */
export const MOCK_WAITING_ROOM_EVENT_SLUG = "liveshow-ky-niem-20-nam-ca-hat";

/** Session of the mock event that uses the waiting room. */
export const MOCK_WAITING_ROOM_SESSION_ID =
  findMockEventSummary(MOCK_WAITING_ROOM_EVENT_SLUG)?.next_session?.id ?? "";

/** Lifetime of a mock queue pass, like `WAITING_ROOM_PASS_TTL` on the gateway. */
const PASS_TTL_MS = 5 * 60_000;

interface QueuePlan {
  peopleAheadAtJoin: number;
  admittedPerSecond: number;
  /** Seconds after joining when the session stops selling, with the resulting state. */
  closesAfter?: { seconds: number; status: Extract<WaitingRoomEntryStatus, "SOLD_OUT" | "SALE_PAUSED"> };
  /** Seconds after joining during which every poll fails like a dropped connection. */
  offlineBetween?: [from: number, to: number];
}

const DEFAULT_PLAN: QueuePlan = { peopleAheadAtJoin: 1_284, admittedPerSecond: 4 };

const PLANS: Record<MockWaitingRoomScenario, QueuePlan> = {
  queue: DEFAULT_PLAN,
  admitted: { peopleAheadAtJoin: 60, admittedPerSecond: 4 },
  "sold-out": { ...DEFAULT_PLAN, closesAfter: { seconds: 10, status: "SOLD_OUT" } },
  "sale-paused": { ...DEFAULT_PLAN, closesAfter: { seconds: 10, status: "SALE_PAUSED" } },
  "connection-lost": { ...DEFAULT_PLAN, offlineBetween: [5, 20] },
  "lost-place": DEFAULT_PLAN,
  "join-error": DEFAULT_PLAN,
};

interface StoredEntry {
  id: string;
  sessionId: string;
  scenario: MockWaitingRoomScenario;
  /** Epoch milliseconds. */
  joinedAt: number;
  /** Epoch milliseconds; set when the buyer was admitted on joining because the room was off. */
  admittedAt?: number;
}

// Entries joined since this page loaded; `lost-place` expires every other entry, so a reload
// loses the place.
const joinedInThisPage = new Set<string>();

function readScenario(): MockWaitingRoomScenario {
  const value = readMockCookie(MOCK_WAITING_ROOM_COOKIE);
  return MOCK_WAITING_ROOM_SCENARIOS.find((item) => item.scenario === value)?.scenario ?? "queue";
}

function readEntries(): StoredEntry[] {
  try {
    const raw = window.localStorage.getItem(ENTRIES_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as StoredEntry[]) : [];
  } catch {
    // Unreadable mock storage behaves like an empty queue.
    return [];
  }
}

function writeEntries(entries: StoredEntry[]): void {
  window.localStorage.setItem(ENTRIES_STORAGE_KEY, JSON.stringify(entries));
}

/** Empties the mock queue so the next visit joins with the scenario picked on /dev/mock. */
export function resetMockWaitingRoom(): void {
  window.localStorage.removeItem(ENTRIES_STORAGE_KEY);
}

function secondsSince(entry: StoredEntry): number {
  return (Date.now() - entry.joinedAt) / 1000;
}

function project(entry: StoredEntry): WaitingRoomEntryDto {
  const detail = findMockSessionDetail(entry.sessionId);
  if (!detail) {
    throw new ApiError(API_ERROR_CODES.sessionNotFound, `Session ${entry.sessionId} not found`, 404);
  }
  const plan = PLANS[entry.scenario];
  const elapsed = secondsSince(entry);
  const remaining = Math.max(0, Math.ceil(plan.peopleAheadAtJoin - plan.admittedPerSecond * elapsed));

  let status: WaitingRoomEntryStatus = remaining === 0 ? "ADMITTED" : "WAITING";
  if (plan.closesAfter && elapsed >= plan.closesAfter.seconds) status = plan.closesAfter.status;
  const isWaiting = status === "WAITING";
  const admittedAt = entry.admittedAt ?? entry.joinedAt + (plan.peopleAheadAtJoin / plan.admittedPerSecond) * 1000;
  const passExpiresAt = admittedAt + PASS_TTL_MS;
  if (status === "ADMITTED" && Date.now() >= passExpiresAt) status = "EXPIRED";
  const isAdmitted = status === "ADMITTED";

  return {
    entryId: entry.id,
    sessionId: entry.sessionId,
    status,
    position: isWaiting ? remaining + 1 : null,
    estimatedWaitSeconds: isWaiting ? Math.ceil(remaining / plan.admittedPerSecond) : null,
    remainingTickets: null,
    passId: isAdmitted ? `mock-pass-${entry.id}` : null,
    passExpiresAt: isAdmitted ? new Date(passExpiresAt).toISOString() : null,
  };
}

function failIfOffline(): void {
  if (!navigator.onLine) throw new ApiError(API_ERROR_CODES.network, "Mock network offline", 0);
}

/**
 * Mock of `POST /api/v1/waiting-room-entries` with `{ sessionId }`.
 * Events without a waiting room are admitted straight away; a buyer already waiting for the
 * session gets the same entry back.
 * @throws ApiError `CATALOG_SESSION_NOT_FOUND` (404), or 500 in the `join-error` scenario
 */
export function mockJoinWaitingRoom(sessionId: string): ApiResponse<WaitingRoomEntryDto> {
  failIfOffline();
  assertMockSession();
  const scenario = readScenario();
  if (scenario === "join-error") {
    throw new ApiError("ERR_INTERNAL", "Mock waiting room failure", 500);
  }
  const detail = findMockSessionDetail(sessionId);
  if (!detail) {
    throw new ApiError(API_ERROR_CODES.sessionNotFound, `Session ${sessionId} not found`, 404);
  }

  const entries = readEntries();
  // Like the gateway, a buyer waiting or holding a valid pass gets the same entry back.
  const waiting = entries.find(
    (entry) => entry.sessionId === sessionId && ["WAITING", "ADMITTED"].includes(project(entry).status),
  );
  if (waiting) return { data: project(waiting), meta: {} };

  const entry: StoredEntry = {
    id: crypto.randomUUID(),
    sessionId,
    // Events without a waiting room let every buyer straight through.
    scenario: detail.event.is_waiting_room_enabled ? scenario : "admitted",
    joinedAt: detail.event.is_waiting_room_enabled ? Date.now() : 0,
    admittedAt: detail.event.is_waiting_room_enabled ? undefined : Date.now(),
  };
  writeEntries([...entries.filter((item) => item.sessionId !== sessionId), entry]);
  joinedInThisPage.add(entry.id);

  const data = project(entry);
  if (detail.session.availability === "SOLD_OUT") data.status = "SOLD_OUT";
  if (detail.event.is_sale_paused) data.status = "SALE_PAUSED";
  return { data, meta: {} };
}

/**
 * Mock of `GET /api/v1/waiting-room-entries/{entryId}`.
 * @throws ApiError `ERR_WAITING_ROOM_ENTRY_NOT_FOUND` (404) when the entry is gone, or in the
 *   `lost-place` scenario after a reload; `CLIENT_NETWORK_ERROR` while the `connection-lost` window is open
 */
export function mockGetWaitingRoomEntry(entryId: string): ApiResponse<WaitingRoomEntryDto> {
  failIfOffline();
  assertMockSession();
  const entries = readEntries();
  const entry = entries.find((item) => item.id === entryId);
  if (!entry || (entry.scenario === "lost-place" && !joinedInThisPage.has(entry.id))) {
    writeEntries(entries.filter((item) => item.id !== entryId));
    throw new ApiError(API_ERROR_CODES.waitingRoomEntryExpired, `Entry ${entryId} expired`, 404);
  }
  const offline = PLANS[entry.scenario].offlineBetween;
  const elapsed = secondsSince(entry);
  if (offline && elapsed >= offline[0] && elapsed < offline[1]) {
    throw new ApiError(API_ERROR_CODES.network, "Mock connection lost", 0);
  }
  return { data: project(entry), meta: {} };
}

/**
 * True once a queue entry of this browser reached the front for the session, standing in for the
 * queue pass the gateway checks. Read by the booking mock.
 * @param sessionId `event_sessions` id
 */
export function hasMockAdmission(sessionId: string): boolean {
  return readEntries().some(
    (entry) => entry.sessionId === sessionId && project(entry).status === "ADMITTED",
  );
}
