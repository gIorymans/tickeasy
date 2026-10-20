import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import type { ApiResponse, PaginationMeta } from "@/lib/api/types";
import type { ServerTimeMeta } from "@/types/booking";
import type { LocalizedTextDto } from "@/types/catalog";
import type { QrCredentialDto, TicketDto, TicketStatus } from "@/types/ticket";
import { findMockEventSummary } from "./catalog.mock";
import { mockHash } from "./seat-map.mock";
import { readMockCookie } from "./mock-utils";
import { assertMockSession } from "./session.mock";

// Mock of "Vé của tôi" and the QR credential. Session times are relative to the current hour, so
// the first two orders always play within the next 24 hours (QR open) and the others later
// (QR not open yet). The scenario comes from a cookie set on /dev/mock. Like a real request, every
// call fails while the browser is offline, so the offline wallet can be tried with DevTools.

export const MOCK_TICKETS_COOKIE = "tickeasy_mock_tickets";

export type MockTicketsScenario = "normal" | "empty" | "past-only" | "slow" | "upcoming-error" | "past-error";

export const MOCK_TICKETS_SCENARIOS: { scenario: MockTicketsScenario; label: string }[] = [
  {
    scenario: "normal",
    label:
      "Đủ loại vé: 2 đơn diễn trong 24 giờ tới, đổi giờ, đổi địa điểm, suất bị hủy (đang hoàn), sự kiện bị hủy (đã hoàn), vé đã hoàn tiền, 12 đơn đã qua",
  },
  { scenario: "empty", label: "Chưa có vé nào" },
  { scenario: "past-only", label: "Không có vé sắp tới, chỉ có vé đã qua" },
  { scenario: "slow", label: "Tải danh sách mất 3 giây (xem khung xương tải)" },
  { scenario: "upcoming-error", label: "Không tải được vé sắp tới" },
  { scenario: "past-error", label: "Không tải được vé đã qua" },
];

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const SLOW_LATENCY_MS = 3_000;
/** Check-in closes this long after the session starts (catalog `checkinClosesAt`). */
const CHECKIN_CLOSE_AFTER_MS = 2 * HOUR_MS;
const QR_LEAD_MS = DAY_MS;
const QR_STEP_SECONDS = 30;

export function readTicketsScenario(): MockTicketsScenario {
  const value = readMockCookie(MOCK_TICKETS_COOKIE);
  return MOCK_TICKETS_SCENARIOS.find((item) => item.scenario === value)?.scenario ?? "normal";
}

/** Simulated latency of the ticket list for the current scenario; null keeps the default. */
export function mockTicketsLatencyMs(): number | undefined {
  return readTicketsScenario() === "slow" ? SLOW_LATENCY_MS : undefined;
}

/** A real request cannot reach the gateway while the browser is offline. */
function assertMockOnline(): void {
  if (!navigator.onLine) throw new ApiError(API_ERROR_CODES.network, "Browser is offline", 0);
}

function text(vi: string, en: string): LocalizedTextDto {
  return { vi, en };
}

function iso(epochMs: number): string {
  return new Date(epochMs).toISOString().replace(".000Z", "Z");
}

interface MockSeat {
  status?: TicketStatus;
  className: LocalizedTextDto;
  zone?: LocalizedTextDto;
  row?: string;
  number?: string;
  /** Hours after the session start of the check-in, for used tickets. */
  checkedInAfterH?: number;
  refund?: TicketDto["refund"];
}

interface MockOrder {
  orderId: string;
  slug: string;
  /** Hours from the start of the current hour; negative for sessions already over. */
  startsInH: number;
  durationH?: number;
  sessionStatus?: TicketDto["session"]["status"];
  eventStatus?: TicketDto["event"]["status"];
  /** Session time before the organizer moved it, in hours from the current hour. */
  previousStartsInH?: number;
  previousVenue?: LocalizedTextDto;
  seats: MockSeat[];
}

const STANDING = text("Vé đứng", "Standing");
const STANDING_ZONE = text("Khu đứng", "Standing area");
const VIP = text("VIP", "VIP");
const ZONE_A = text("Khu A", "Zone A");
const ZONE_B = text("Khu B", "Zone B");
const REGULAR = text("Vé thường", "Regular");
const ADMISSION = text("Vé vào cửa", "Admission");
const RUNNER = text("Cự ly 10 km", "10 km race");

/** Orders of sessions not over yet, in no particular order: the screen sorts them. */
const UPCOMING_ORDERS: MockOrder[] = [
  {
    orderId: "b7f1c2a0-0001-4d1e-9a10-000000000001",
    slug: "concert-rock-mua-thu",
    startsInH: 5,
    durationH: 3,
    seats: [
      { className: STANDING, zone: STANDING_ZONE },
      { className: STANDING, zone: STANDING_ZONE },
    ],
  },
  {
    orderId: "b7f1c2a0-0002-4d1e-9a10-000000000002",
    slug: "dem-nhac-trinh-cong-son-2026",
    startsInH: 20,
    previousStartsInH: 44,
    seats: [{ className: VIP, zone: ZONE_A, row: "F", number: "12" }],
  },
  {
    orderId: "b7f1c2a0-0003-4d1e-9a10-000000000003",
    slug: "vong-chung-ket-bong-ro-quoc-gia",
    startsInH: 3 * 24 + 6,
    seats: [
      { className: REGULAR, zone: ZONE_B, row: "C", number: "7" },
      { className: REGULAR, zone: ZONE_B, row: "C", number: "8" },
      {
        status: "VOIDED",
        className: REGULAR,
        zone: ZONE_B,
        row: "C",
        number: "9",
        refund: { status: "SUCCESS", refund_amount: 280_000, reason: "TICKET_CANCELLED" },
      },
    ],
  },
  {
    orderId: "b7f1c2a0-0004-4d1e-9a10-000000000004",
    slug: "trien-lam-anh-di-san-hoi-an",
    startsInH: 6 * 24 + 2,
    sessionStatus: "CANCELLED",
    seats: [
      {
        status: "VOIDED",
        className: ADMISSION,
        refund: { status: "PENDING", refund_amount: 150_000, reason: "SESSION_CANCELLED" },
      },
      {
        status: "VOIDED",
        className: ADMISSION,
        refund: { status: "PENDING", refund_amount: 150_000, reason: "SESSION_CANCELLED" },
      },
    ],
  },
  {
    orderId: "b7f1c2a0-0005-4d1e-9a10-000000000005",
    slug: "le-hoi-phao-hoa-quoc-te-da-nang",
    startsInH: 12 * 24 + 3,
    previousVenue: text("Cầu Rồng, bờ Đông sông Hàn", "Dragon Bridge, east bank of the Han River"),
    seats: [{ className: VIP, zone: text("Khán đài A", "Stand A"), row: "B", number: "21" }],
  },
  {
    orderId: "b7f1c2a0-0006-4d1e-9a10-000000000006",
    slug: "nhac-kich-chuyen-tinh-ben-song-han",
    startsInH: 20 * 24 + 4,
    eventStatus: "CANCELLED",
    sessionStatus: "CANCELLED",
    seats: [
      {
        status: "VOIDED",
        className: VIP,
        zone: ZONE_A,
        row: "AA",
        number: "102",
        refund: { status: "SUCCESS", refund_amount: 1_200_000, reason: "EVENT_CANCELLED" },
      },
    ],
  },
];

const PAST_SLUGS = [
  "dem-jazz-ho-tay",
  "giai-chay-dem-ha-noi-2026",
  "kich-noi-tieng-chuong-chieu",
  "hoi-nghi-khoi-nghiep-sai-gon",
  "dem-nhac-acoustic-cuoi-tuan",
  "liveshow-ky-niem-20-nam-ca-hat",
];

/** Twelve orders of sessions already over, newest first: used, never scanned, refunded. */
function pastOrders(): MockOrder[] {
  return Array.from({ length: 12 }, (_, index): MockOrder => {
    const slug = PAST_SLUGS[index % PAST_SLUGS.length] ?? "dem-jazz-ho-tay";
    const startsInH = -(index + 1) * 9 * 24 - 4;
    const orderId = `c8a2d3b1-${String(index + 1).padStart(4, "0")}-4e2f-8b21-0000000000${String(index + 1).padStart(2, "0")}`;
    if (slug === "giai-chay-dem-ha-noi-2026") {
      return { orderId, slug, startsInH, seats: [{ className: RUNNER }] };
    }
    if (slug === "kich-noi-tieng-chuong-chieu") {
      return {
        orderId,
        slug,
        startsInH,
        seats: [
          {
            status: "VOIDED",
            className: REGULAR,
            zone: text("Tầng 1", "Floor 1"),
            row: "D",
            number: "4",
            refund: { status: "SUCCESS", refund_amount: 350_000, reason: "TICKET_CANCELLED" },
          },
        ],
      };
    }
    return {
      orderId,
      slug,
      startsInH,
      seats: [
        { status: "CHECKED_IN", className: VIP, zone: ZONE_A, row: "E", number: "3", checkedInAfterH: -0.5 },
        { status: "CHECKED_IN", className: VIP, zone: ZONE_A, row: "E", number: "4", checkedInAfterH: -0.4 },
      ],
    };
  });
}

/** Start of the current hour, so times stay put between calls within the hour. */
function baseTime(): number {
  return Math.floor(Date.now() / HOUR_MS) * HOUR_MS;
}

function toTicketDtos(order: MockOrder, base: number): TicketDto[] {
  const summary = findMockEventSummary(order.slug);
  if (!summary) return [];
  const startsAt = base + order.startsInH * HOUR_MS;
  const endsAt = startsAt + (order.durationH ?? 2) * HOUR_MS;
  const isOver = endsAt <= Date.now();
  const sessionId = `${summary.id}-ticket-session-${mockHash(order.orderId) % 1000}`;
  const hasChange = order.previousStartsInH !== undefined || order.previousVenue !== undefined;

  return order.seats.map((seat, index) => {
    const status = seat.status ?? "VALID";
    return {
      id: `${order.orderId.slice(0, 24)}${String(index + 1).padStart(12, "0")}`,
      order_id: order.orderId,
      status,
      ticket_class_name: seat.className,
      zone_name: seat.zone ?? null,
      seat_row: seat.row ?? null,
      seat_number: seat.number ?? null,
      checked_in_at:
        status === "CHECKED_IN" ? iso(startsAt + (seat.checkedInAfterH ?? 0) * HOUR_MS) : null,
      refund: seat.refund ?? null,
      event: {
        id: summary.id,
        slug: summary.slug,
        name: summary.name,
        status: order.eventStatus ?? (isOver ? "COMPLETED" : "PUBLISHED"),
        venue_name: summary.venue.name,
        city_name: summary.venue.city.name,
      },
      session: {
        id: sessionId,
        starts_at: iso(startsAt),
        ends_at: iso(endsAt),
        status: order.sessionStatus ?? (isOver ? "COMPLETED" : "SCHEDULED"),
      },
      schedule_change: hasChange
        ? {
            previous_starts_at:
              order.previousStartsInH === undefined ? null : iso(base + order.previousStartsInH * HOUR_MS),
            previous_venue_name: order.previousVenue ?? null,
            changed_at: iso(base - 2 * DAY_MS),
          }
        : null,
    };
  });
}

function upcomingTickets(): TicketDto[] {
  const scenario = readTicketsScenario();
  if (scenario === "empty" || scenario === "past-only") return [];
  const base = baseTime();
  return UPCOMING_ORDERS.flatMap((order) => toTicketDtos(order, base));
}

function serverMeta(): ServerTimeMeta {
  return { server_time: new Date().toISOString() };
}

/**
 * Mock of `GET /api/v1/accounts/me/tickets?timeframe=upcoming`.
 * @throws ApiError `CLIENT_NETWORK_ERROR` while offline, 503 in the `upcoming-error` scenario
 */
export function mockGetUpcomingTickets(): ApiResponse<TicketDto[], ServerTimeMeta> {
  assertMockOnline();
  assertMockSession();
  if (readTicketsScenario() === "upcoming-error") {
    throw new ApiError("TICKETING_UNAVAILABLE", "Mock ticket list failure", 503);
  }
  return { data: upcomingTickets(), meta: serverMeta() };
}

/**
 * Mock of `GET /api/v1/accounts/me/tickets?timeframe=past&page=&page_size=`, one ticket group per
 * order, newest session first.
 * @throws ApiError `CLIENT_NETWORK_ERROR` while offline, 503 in the `past-error` scenario
 */
export function mockGetPastTickets(page: number, pageSize: number): ApiResponse<TicketDto[], PaginationMeta & ServerTimeMeta> {
  assertMockOnline();
  assertMockSession();
  const scenario = readTicketsScenario();
  if (scenario === "past-error") throw new ApiError("TICKETING_UNAVAILABLE", "Mock past tickets failure", 503);
  const orders = scenario === "empty" ? [] : pastOrders();
  const start = (page - 1) * pageSize;
  const base = baseTime();
  // Paged by order so the tickets of one order never split across pages.
  const data = orders.slice(start, start + pageSize).flatMap((order) => toTicketDtos(order, base));
  return {
    data,
    meta: {
      total: orders.length,
      page,
      page_size: pageSize,
      has_next: start + pageSize < orders.length,
      ...serverMeta(),
    },
  };
}

/**
 * Mock of `GET /api/v1/tickets/{ticketId}/qr-credential`, deciding the QR state the way
 * dynamic-qr-flow.md 1.1 describes.
 * @throws ApiError `TICKET_NOT_FOUND` (404) for a ticket of another account or none at all
 */
export function mockGetQrCredential(ticketId: string): ApiResponse<QrCredentialDto, ServerTimeMeta> {
  assertMockOnline();
  assertMockSession();
  const ticket = upcomingTickets().find((item) => item.id === ticketId);
  if (!ticket) throw new ApiError("TICKET_NOT_FOUND", `Ticket ${ticketId} not found`, 404);

  const now = Date.now();
  const startsAt = Date.parse(ticket.session.starts_at);
  const closesAt = startsAt + CHECKIN_CLOSE_AFTER_MS;
  const meta = serverMeta();
  if (ticket.status === "VOIDED") return { data: { qr_state: "VOIDED" }, meta };
  if (ticket.status === "CHECKED_IN") {
    return { data: { qr_state: "USED", checked_in_at: ticket.checked_in_at ?? iso(now) }, meta };
  }
  if (now < startsAt - QR_LEAD_MS) {
    return { data: { qr_state: "LOCKED", available_at: iso(startsAt - QR_LEAD_MS) }, meta };
  }
  if (now > closesAt) return { data: { qr_state: "EXPIRED" }, meta };
  return {
    data: {
      qr_state: "ACTIVE",
      // Stand-in secret derived from the ticket id; the gateway hands out `qr_secret_hash`.
      qr_key: btoa(`mock-qr-key:${ticket.id}:${mockHash(ticket.id)}`),
      step_seconds: QR_STEP_SECONDS,
      valid_until: iso(closesAt),
    },
    meta,
  };
}
