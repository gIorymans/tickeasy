import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import type { ApiResponse, PaginationMeta } from "@/lib/api/types";
import type { ServerTimeMeta } from "@/types/booking";
import type { LocalizedTextDto } from "@/types/catalog";
import type { QrCredentialDto, TicketDetailDto, TicketDto, TicketStatus } from "@/types/ticket";
import { findMockCancellation, mockCancellationStatus, mockTicketRefund } from "./cancellation-state.mock";
import { findMockEventSummary } from "./catalog.mock";
import { mockGetEventDetail } from "./event-detail.mock";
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
      "Đủ loại vé: 2 đơn diễn trong 24 giờ tới, đổi giờ, đổi địa điểm, suất bị hủy (đang hoàn), sự kiện bị hủy (đã hoàn), vé đã hoàn tiền, vé không hoàn, 12 đơn đã qua",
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
/** Check-in opens this long before the session starts (catalog `checkinOpensAt`). */
const CHECKIN_OPEN_BEFORE_MS = 2 * HOUR_MS;
/** Recipient printed on every mock ticket: the mock buyer. */
const MOCK_RECIPIENT = { name: "Nguyễn Văn An", phone: "0901234567" };
/** A ticket that exists but belongs to another account, to try `TICKET_ACCESS_DENIED`. */
export const MOCK_FOREIGN_TICKET_ID = "d9b3e4c2-0000-4f30-9c32-000000000001";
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
export function assertMockOnline(): void {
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
  /** What the buyer paid for the ticket after the voucher; the event's lowest price when absent. */
  paidPrice?: number;
  /** Immutable unit price snapshots printed in the order history. */
  listPrice?: number;
  salePrice?: number;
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
  /** Entry gate of the order's zone; absent when the organizer has not assigned one. */
  gate?: LocalizedTextDto;
  /** Gate guidance published by the organizer; absent when none yet. */
  entryInstructions?: LocalizedTextDto;
  /** Voucher used on the order; its discount is already taken off the seats' `paidPrice`. */
  voucher?: { code: string; discountAmount: number };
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
const DIAMOND = text("Diamond", "Diamond");

/** Orders of sessions not over yet, in no particular order: the screen sorts them. */
const UPCOMING_ORDERS: MockOrder[] = [
  {
    orderId: "b7f1c2a0-0001-4d1e-9a10-000000000001",
    slug: "concert-rock-mua-thu",
    startsInH: 5,
    durationH: 3,
    gate: text("Cổng 2 (khu đứng)", "Gate 2 (standing area)"),
    entryInstructions: text(
      "Xếp hàng theo lối Cổng 2 trên đường Nguyễn Du. Mở mã QR trước khi đến lượt và tăng độ sáng màn hình.\nKhông mang chai thủy tinh, đồ ăn và ô dài vào khu sự kiện.",
      "Queue at Gate 2 on Nguyen Du Street. Open the QR code before your turn and turn up the screen brightness.\nGlass bottles, food and long umbrellas are not allowed inside.",
    ),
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
    gate: text("Cổng A", "Gate A"),
    entryInstructions: text(
      "Khán giả hạng VIP vào bằng Cổng A, bên trái sảnh chính. Nhân viên sẽ dẫn bạn đến hàng ghế.",
      "VIP guests enter through Gate A, left of the main hall. Staff will show you to your row.",
    ),
    seats: [{ className: VIP, zone: ZONE_A, row: "F", number: "12" }],
  },
  {
    orderId: "b7f1c2a0-0003-4d1e-9a10-000000000003",
    slug: "vong-chung-ket-bong-ro-quoc-gia",
    startsInH: 3 * 24 + 6,
    seats: [
      { className: REGULAR, zone: ZONE_B, row: "C", number: "7" },
      { className: REGULAR, zone: ZONE_B, row: "C", number: "8" },
      { className: REGULAR, zone: ZONE_B, row: "C", number: "9" },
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
        paidPrice: 150_000,
        refund: { status: "PENDING", refund_amount: 150_000, reason: "SESSION_CANCELLED" },
      },
      {
        status: "VOIDED",
        className: ADMISSION,
        paidPrice: 150_000,
        refund: { status: "PENDING", refund_amount: 150_000, reason: "SESSION_CANCELLED" },
      },
    ],
  },
  {
    orderId: "b7f1c2a0-0005-4d1e-9a10-000000000005",
    slug: "le-hoi-phao-hoa-quoc-te-da-nang",
    startsInH: 12 * 24 + 3,
    previousVenue: text("Cầu Rồng, bờ Đông sông Hàn", "Dragon Bridge, east bank of the Han River"),
    gate: text("Cổng số 4, khán đài A", "Gate 4, Stand A"),
    seats: [
      { className: VIP, zone: text("Khán đài A", "Stand A"), row: "B", number: "21", listPrice: 1_800_000, salePrice: 1_500_000, paidPrice: 1_500_000 },
    ],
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
        paidPrice: 1_200_000,
        refund: { status: "SUCCESS", refund_amount: 1_200_000, reason: "EVENT_CANCELLED" },
      },
    ],
  },
  {
    // The event's policy is "Không hoàn", so the ticket detail says why it cannot be cancelled.
    orderId: "b7f1c2a0-0007-4d1e-9a10-000000000007",
    slug: "giai-chay-dem-ha-noi-2026",
    startsInH: 9 * 24 + 1,
    entryInstructions: text(
      "Nhận số đeo tại lều vận động viên trước giờ xuất phát 60 phút, xuất trình mã QR khi nhận.",
      "Collect your bib at the runners tent 60 minutes before the start and show the QR code there.",
    ),
    seats: [{ className: RUNNER }],
  },
  {
    // Cancellable at the 70% tier: two 10.000.000 ₫ seats bought with a voucher.
    orderId: "b7f1c2a0-0008-4d1e-9a10-000000000008",
    slug: "liveshow-ky-niem-20-nam-ca-hat",
    startsInH: 20 * 24 + 5,
    gate: text("Cổng VIP, sảnh A", "VIP gate, Hall A"),
    voucher: { code: "TRIAN20NAM", discountAmount: 1_000_000 },
    seats: [
      { className: DIAMOND, zone: DIAMOND, row: "A", number: "5", paidPrice: 9_500_000 },
      { className: DIAMOND, zone: DIAMOND, row: "A", number: "6", paidPrice: 9_500_000 },
    ],
  },
  {
    // Cancellable at the 50% tier, the last one with a refund: three standing tickets.
    orderId: "b7f1c2a0-0009-4d1e-9a10-000000000009",
    slug: "dem-nhac-acoustic-cuoi-tuan",
    startsInH: 8 * 24 + 2,
    seats: [
      { className: STANDING, zone: STANDING_ZONE, paidPrice: 250_000 },
      { className: STANDING, zone: STANDING_ZONE, paidPrice: 250_000 },
      { className: STANDING, zone: STANDING_ZONE, paidPrice: 250_000 },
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
            paidPrice: 500_000,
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

/** What the buyer paid for one ticket of the order. */
function mockPaidPrice(order: MockOrder, seat: MockSeat): number {
  return seat.paidPrice ?? findMockEventSummary(order.slug)?.min_price ?? 0;
}

/** Start of the current hour, so times stay put between calls within the hour. */
function baseTime(): number {
  return Math.floor(Date.now() / HOUR_MS) * HOUR_MS;
}

/** Id of the ticket at `index` in a mock order, stable across calls. */
function mockTicketId(orderId: string, index: number): string {
  return `${orderId.slice(0, 24)}${String(index + 1).padStart(12, "0")}`;
}

function toTicketDtos(order: MockOrder, base: number): TicketDto[] {
  const summary = findMockEventSummary(order.slug);
  if (!summary) return [];
  const startsAt = base + order.startsInH * HOUR_MS;
  const endsAt = startsAt + (order.durationH ?? 2) * HOUR_MS;
  const isOver = endsAt <= Date.now();
  const sessionId = `${summary.id}-ticket-session-${mockHash(order.orderId) % 1000}`;
  const hasChange = order.previousStartsInH !== undefined || order.previousVenue !== undefined;
  const cancellation = findMockCancellation(order.orderId);
  const cancellationStatus = cancellation ? mockCancellationStatus(cancellation) : null;
  // A buyer cancellation voids every valid ticket of the order and refunds each at the same rate.
  // Ticketing keeps them `CANCELLATION_PENDING` until the refund ends; the web types have no such
  // ticket state yet, so the mock shows them voided with the refund still pending.
  const cancelledRefund = (seat: MockSeat): TicketDto["refund"] => {
    if (!cancellation || cancellation.refundAmount === 0) return null;
    const refundStatus =
      cancellationStatus === "COMPLETED" ? "SUCCESS" : cancellationStatus === "FAILED" ? "FAILED" : "PENDING";
    return {
      status: refundStatus,
      refund_amount: mockTicketRefund(mockPaidPrice(order, seat), cancellation.refundRateBp),
      reason: "TICKET_CANCELLED",
    };
  };

  return order.seats.map((seat, index) => {
    const isCancelled = cancellation !== null && (seat.status ?? "VALID") === "VALID";
    const status = isCancelled ? "VOIDED" : (seat.status ?? "VALID");
    return {
      id: mockTicketId(order.orderId, index),
      order_id: order.orderId,
      status,
      ticket_class_name: seat.className,
      zone_name: seat.zone ?? null,
      seat_row: seat.row ?? null,
      seat_number: seat.number ?? null,
      checked_in_at:
        status === "CHECKED_IN" ? iso(startsAt + (seat.checkedInAfterH ?? 0) * HOUR_MS) : null,
      refund: isCancelled ? cancelledRefund(seat) : (seat.refund ?? null),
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

/** Every mock order the scenario lists, upcoming and past, for lookups by ticket or order id. */
function allOrders(): MockOrder[] {
  const scenario = readTicketsScenario();
  if (scenario === "empty") return [];
  return scenario === "past-only" ? pastOrders() : [...UPCOMING_ORDERS, ...pastOrders()];
}

interface MockTicketMatch {
  order: MockOrder;
  ticket: TicketDto;
}

/**
 * Throws what the gateway answers for a ticket that is not the buyer's (dynamic-qr-flow.md 1.1).
 * @throws ApiError `TICKET_ACCESS_DENIED` (403) for `MOCK_FOREIGN_TICKET_ID`, `TICKET_NOT_FOUND` (404)
 */
function requireMockTicket(ticketId: string): MockTicketMatch {
  if (ticketId === MOCK_FOREIGN_TICKET_ID) {
    throw new ApiError("TICKET_ACCESS_DENIED", `Ticket ${ticketId} belongs to another account`, 403);
  }
  const base = baseTime();
  for (const order of allOrders()) {
    const ticket = toTicketDtos(order, base).find((item) => item.id === ticketId);
    if (ticket) return { order, ticket };
  }
  throw new ApiError("TICKET_NOT_FOUND", `Ticket ${ticketId} not found`, 404);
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
 * @throws ApiError `TICKET_NOT_FOUND` (404), `TICKET_ACCESS_DENIED` (403) for `MOCK_FOREIGN_TICKET_ID`
 */
export function mockGetQrCredential(ticketId: string): ApiResponse<QrCredentialDto, ServerTimeMeta> {
  assertMockOnline();
  assertMockSession();
  const { ticket } = requireMockTicket(ticketId);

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

/**
 * Mock of `GET /api/v1/tickets/{ticketId}`: the list fields plus venue, check-in times, gate,
 * recipient and the order's refund policy (the event's policy in the mocks).
 * @throws ApiError `TICKET_NOT_FOUND` (404), `TICKET_ACCESS_DENIED` (403), network error offline
 */
export function mockGetTicketDetail(ticketId: string): ApiResponse<TicketDetailDto, ServerTimeMeta> {
  assertMockOnline();
  assertMockSession();
  const { order, ticket } = requireMockTicket(ticketId);
  const event = mockGetEventDetail(order.slug).data;
  const startsAt = Date.parse(ticket.session.starts_at);
  return {
    data: {
      ...ticket,
      event: { ...ticket.event, venue_address: event.venue.address, venue_location: event.venue.location },
      session: {
        ...ticket.session,
        checkin_opens_at: iso(startsAt - CHECKIN_OPEN_BEFORE_MS),
        checkin_closes_at: iso(startsAt + CHECKIN_CLOSE_AFTER_MS),
      },
      gate_name: order.gate ?? null,
      entry_instructions: order.entryInstructions ?? null,
      recipient: MOCK_RECIPIENT,
      refund_policy: event.refund_policy,
    },
    meta: serverMeta(),
  };
}

/** One mock order as the cancellation mocks need it: session start, tickets and what was paid. */
export interface MockOrderSnapshot {
  orderId: string;
  slug: string;
  /** Epoch milliseconds. */
  startsAt: number;
  tickets: (TicketDto & { paid_price: number; list_price: number; sale_price: number; discount_allocated: number })[];
  voucher: { code: string; discountAmount: number } | null;
}

/** The order of the scenario with this id, or null when the buyer has none. */
export function findMockOrder(orderId: string): MockOrderSnapshot | null {
  const order = allOrders().find((item) => item.orderId === orderId);
  if (!order) return null;
  const base = baseTime();
  const tickets = toTicketDtos(order, base).map((ticket, index) => {
    const seat = order.seats[index];
    const paid = seat ? mockPaidPrice(order, seat) : 0;
    const discount = order.voucher?.discountAmount ?? 0;
    const allocated = Math.floor(discount / order.seats.length) + (index < discount % order.seats.length ? 1 : 0);
    const sale = seat?.salePrice ?? paid + allocated;
    return { ...ticket, paid_price: paid, list_price: seat?.listPrice ?? sale, sale_price: sale, discount_allocated: allocated };
  });
  return { orderId, slug: order.slug, startsAt: base + order.startsInH * HOUR_MS, tickets, voucher: order.voucher ?? null };
}

/** Id of a ticket of upcoming mock order `orderNo` (1 to 9). */
function upcomingTicketId(orderNo: number, index = 0): string {
  const no = String(orderNo);
  return mockTicketId(`b7f1c2a0-${no.padStart(4, "0")}-4d1e-9a10-${no.padStart(12, "0")}`, index);
}

/**
 * Ticket detail pages to open from /dev/mock, one per state of the screen. Ids only, so the dev
 * page renders the same list on the server and in the browser.
 */
export function mockTicketDetailLinks(): { ticketId: string; label: string }[] {
  const upcoming = upcomingTicketId;
  const past = pastOrders();
  const usedOrder = past.find((order) => order.seats.some((seat) => seat.status === "CHECKED_IN"));
  const expiredOrder = past.find((order) => order.slug === "giai-chay-dem-ha-noi-2026");

  const links: { ticketId: string | null; label: string }[] = [
    { ticketId: upcoming(1), label: "Mã QR đang mở, có cổng và hướng dẫn vào cổng" },
    { ticketId: upcoming(2), label: "Mã QR đang mở, suất vừa đổi giờ" },
    { ticketId: upcoming(3), label: "Chưa mở QR, đã qua mốc hoàn cuối, chưa có cổng" },
    { ticketId: upcoming(8), label: "Chưa mở QR, được hủy vé (đơn 2 vé, hoàn 70%, có mã giảm giá)" },
    { ticketId: upcoming(9), label: "Chưa mở QR, được hủy vé (đơn 3 vé, hoàn 50%, mốc hoàn cuối)" },
    { ticketId: upcoming(5), label: "Chưa mở QR, được hủy vé (đơn 1 vé, hoàn 50%)" },
    { ticketId: upcoming(7), label: "Chưa mở QR, chính sách không hoàn" },
    { ticketId: upcoming(3, 2), label: "Đã hoàn tiền" },
    { ticketId: upcoming(4), label: "Đã hủy, suất bị hủy và đang hoàn tiền" },
    { ticketId: usedOrder ? mockTicketId(usedOrder.orderId, 0) : null, label: "Đã sử dụng" },
    { ticketId: expiredOrder ? mockTicketId(expiredOrder.orderId, 0) : null, label: "Hết hạn (chưa soát, suất đã qua)" },
    { ticketId: "00000000-0000-4000-8000-000000000000", label: "Vé không tồn tại" },
    { ticketId: MOCK_FOREIGN_TICKET_ID, label: "Vé của tài khoản khác (không có quyền xem)" },
  ];
  return links.flatMap((link) => (link.ticketId ? [{ ticketId: link.ticketId, label: link.label }] : []));
}

/** "Yêu cầu hủy vé" pages to open from /dev/mock, one per state of the preview. */
export function mockCancelTicketLinks(): { ticketId: string; label: string }[] {
  const usedOrder = pastOrders().find((order) => order.seats.some((seat) => seat.status === "CHECKED_IN"));
  const links: { ticketId: string | null; label: string }[] = [
    { ticketId: upcomingTicketId(8), label: "Đơn 2 vé, hoàn 70%, có mã giảm giá, mốc kế tiếp giảm còn 50%" },
    { ticketId: upcomingTicketId(9, 1), label: "Đơn 3 vé, hoàn 50%, mốc kế tiếp không còn hoàn" },
    { ticketId: upcomingTicketId(5), label: "Đơn 1 vé, hoàn 50%" },
    { ticketId: upcomingTicketId(7), label: "Chính sách không hoàn" },
    { ticketId: upcomingTicketId(3), label: "Đã qua mốc hoàn cuối" },
    { ticketId: usedOrder ? mockTicketId(usedOrder.orderId, 0) : null, label: "Đơn có vé đã soát" },
    { ticketId: upcomingTicketId(4), label: "Vé đã bị hủy do suất diễn bị hủy" },
  ];
  return links.flatMap((link) => (link.ticketId ? [{ ticketId: link.ticketId, label: link.label }] : []));
}
