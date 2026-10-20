import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import type {
  AccountLimitDetailDto,
  CreateReservationRequestDto,
  ReservationDto,
  ReservationSummaryDto,
  SeatDto,
  SeatUnavailableDetailDto,
  ServerTimeMeta,
  SessionBookingDto,
  SoldOutDetailDto,
  TicketInventoryDto,
} from "@/types/booking";
import type { CheckoutItemDto, CheckoutPricingDto, RecipientDto } from "@/types/checkout";
import type { CreatedOrderDto } from "@/types/payment";
import type { EventDetailDto } from "@/types/event-detail";
import { findMockSessionDetail, mockGetEventDetail } from "./event-detail.mock";
import { readMockCookie } from "./mock-utils";
import { buildMockSeatMap, buildMockZoneSeats, mockHash } from "./seat-map.mock";
import { assertMockSession } from "./session.mock";
import type { MockMomoOutcome } from "./payment.mock";
import { hasMockAdmission } from "./waiting-room.mock";

// Mock of booking step 1: inventory, seats and holds. State lives in localStorage so a reload and
// every tab see the same holds, the way booking-service keeps them in Redis. The scenario comes
// from a cookie set on /dev/mock; its clock starts when /dev/mock resets the state.

export const MOCK_BOOKING_COOKIE = "tickeasy_mock_booking";

const STATE_STORAGE_KEY = "tickeasy_mock_booking_state";

export type MockBookingScenario =
  | "normal"
  | "live-holds"
  | "seat-conflict"
  | "sold-out"
  | "account-limit"
  | "purchased-before"
  | "sale-paused"
  | "active-reservation"
  | "expiring"
  | "hold-error"
  | "context-error"
  | "checkout-error"
  | "voucher-error"
  | "recipient-error"
  | "profile-error"
  | "payment-slow"
  | "payment-methods-error"
  | "payment-methods-empty"
  | "payment-hold-expired"
  | "payment-price-changed"
  | "payment-voucher-invalid"
  | "payment-event-cancelled"
  | "payment-error"
  | "payment-lost-response";

export const MOCK_BOOKING_SCENARIOS: { scenario: MockBookingScenario; label: string }[] = [
  { scenario: "normal", label: "Bình thường: giữ chỗ 10 phút" },
  { scenario: "live-holds", label: "Người khác lần lượt giữ ghế, cứ 4 giây thêm một ghế xám" },
  { scenario: "seat-conflict", label: "Xung đột ghế: lần giữ chỗ đầu báo ghế đầu tiên vừa có người chọn" },
  { scenario: "sold-out", label: "Hết vé: lần giữ chỗ đầu báo hạng vé đầu tiên trong đơn vừa hết" },
  { scenario: "account-limit", label: "Vượt giới hạn tài khoản: lần giữ chỗ đầu báo tài khoản vừa mua thêm vé ở nơi khác" },
  { scenario: "purchased-before", label: "Tài khoản đã mua 2 vé cho sự kiện trước đó" },
  { scenario: "sale-paused", label: "Ban tổ chức tạm dừng bán ngay lúc bấm giữ chỗ" },
  { scenario: "active-reservation", label: "Đã có phiên giữ chỗ còn hiệu lực (còn 6 phút) cho sự kiện" },
  { scenario: "expiring", label: "Giữ chỗ sắp hết hạn: chỉ giữ 70 giây (thử nền đỏ và hết giờ)" },
  { scenario: "hold-error", label: "Giữ chỗ lỗi hệ thống" },
  { scenario: "context-error", label: "Không tải được thông tin đặt vé" },
  { scenario: "checkout-error", label: "Bước 2: không tải được tóm tắt đơn hàng" },
  { scenario: "voucher-error", label: "Bước 2: áp mã giảm giá lỗi hệ thống" },
  { scenario: "recipient-error", label: "Bước 2: lưu thông tin người nhận vé lỗi hệ thống" },
  { scenario: "profile-error", label: "Bước 2: lưu được người nhận vé nhưng cập nhật hồ sơ lỗi" },
  { scenario: "payment-slow", label: "Bước 3: tạo thanh toán mất 4 giây (xem Đang tạo thanh toán..., thử bấm lặp)" },
  { scenario: "payment-methods-error", label: "Bước 3: không tải được phương thức thanh toán" },
  { scenario: "payment-methods-empty", label: "Bước 3: không có phương thức thanh toán nào đang bật" },
  { scenario: "payment-hold-expired", label: "Bước 3: máy chủ báo giữ chỗ vừa hết hạn lúc bấm thanh toán" },
  {
    scenario: "payment-price-changed",
    label: "Bước 3: lần bấm thanh toán đầu, giá hạng vé đầu tiên trong đơn vừa tăng 50.000 ₫",
  },
  {
    scenario: "payment-voucher-invalid",
    label: "Bước 3: lần bấm thanh toán đầu, mã giảm giá đã áp dụng vừa hết lượt (áp mã TICKEASY10 ở bước 2 trước)",
  },
  { scenario: "payment-event-cancelled", label: "Bước 3: ban tổ chức vừa hủy sự kiện lúc bấm thanh toán" },
  { scenario: "payment-error", label: "Bước 3: lần tạo thanh toán đầu lỗi hệ thống, thử lại thì được" },
  {
    scenario: "payment-lost-response",
    label:
      "Bước 3: lần đầu máy chủ đã tạo giao dịch nhưng mất kết nối trước khi trả lời; thử lại gửi cùng idempotency key, không tạo giao dịch trùng",
  },
];

const HOLD_MS = 10 * 60_000;
const EXPIRING_HOLD_MS = 70_000;
const ACTIVE_RESERVATION_LEFT_MS = 6 * 60_000;
const DEFAULT_GA_REMAINING = 120;
/** `live-holds`: another buyer holds one more seat of the zone every this many seconds. */
const LIVE_HOLD_INTERVAL_S = 4;
const LIVE_HOLD_MAX_SHARE = 0.3;
/** GA classes the inventory reports as sold out (dem-jazz-ho-tay, table for four). */
const SOLD_OUT_CLASS_IDS: ReadonlySet<string> = new Set(["6711b2e0d3c2b4e5f6070011-tc4"]);

export interface StoredReservation {
  id: string;
  sessionId: string;
  eventId: string;
  /** Epoch milliseconds. */
  expiresAt: number;
  seatIds: string[];
  gaItems: { ticketClassId: string; quantity: number }[];
}

export interface MockBookingState {
  /** Epoch milliseconds when /dev/mock last reset the state. */
  startedAt: number;
  /** Seats taken by "another buyer" after a seat conflict. */
  takenSeatIds: string[];
  soldOutClassIds: string[];
  /** Tickets bought elsewhere after the `account-limit` failure. */
  purchasedCount: number;
  isSalePaused: boolean;
  /** One-shot failures already played in this run. */
  played: string[];
  reservations: StoredReservation[];
  /** Step 2: voucher code applied to each hold, by reservation id. */
  vouchers: Record<string, string>;
  /** Step 2: recipient saved on each hold, by reservation id. */
  recipients: Record<string, RecipientDto>;
  /** Step 3: price change of a ticket class (VND integer added), set by `payment-price-changed`. */
  priceAdjustments: Record<string, number>;
  /** Step 3: voucher codes used up meanwhile, set by `payment-voucher-invalid`. */
  exhaustedVoucherCodes: string[];
  /** Step 3: events cancelled meanwhile, set by `payment-event-cancelled`. */
  cancelledEventIds: string[];
  /** Step 3: created orders by idempotency key, with the request they answered. */
  orders: Record<string, StoredOrder>;
  /** Payment result: what the stand-in MoMo page decided, by transaction id. */
  paymentOutcomes: Record<string, StoredPaymentOutcome>;
}

export interface StoredOrder {
  reservationId: string;
  fingerprint: string;
  response: CreatedOrderDto;
  /**
   * Snapshot taken when the order was created: the hold, its priced tickets and the recipient, so
   * the order keeps them after the hold ends. Missing on orders stored before TASK 10.
   */
  snapshot?: {
    reservation: StoredReservation;
    items: CheckoutItemDto[];
    pricing: CheckoutPricingDto;
    contactEmail: string | null;
  };
}

export interface StoredPaymentOutcome {
  outcome: MockMomoOutcome;
  /** Epoch milliseconds when the buyer left the MoMo page. */
  decidedAt: number;
  /** The final result already changed the inventory (tickets sold, hold released). */
  isSettled: boolean;
}

function initialState(): MockBookingState {
  return {
    startedAt: Date.now(),
    takenSeatIds: [],
    soldOutClassIds: [],
    purchasedCount: 0,
    isSalePaused: false,
    played: [],
    reservations: [],
    vouchers: {},
    recipients: {},
    priceAdjustments: {},
    exhaustedVoucherCodes: [],
    cancelledEventIds: [],
    orders: {},
    paymentOutcomes: {},
  };
}

/** Scenario picked on /dev/mock, shared with the step 2 mock. */
export function readScenario(): MockBookingScenario {
  const value = readMockCookie(MOCK_BOOKING_COOKIE);
  return MOCK_BOOKING_SCENARIOS.find((item) => item.scenario === value)?.scenario ?? "normal";
}

export function readState(): MockBookingState {
  try {
    const raw = window.localStorage.getItem(STATE_STORAGE_KEY);
    if (!raw) return initialState();
    return { ...initialState(), ...(JSON.parse(raw) as Partial<MockBookingState>) };
  } catch {
    // Unreadable mock storage behaves like a fresh run.
    return initialState();
  }
}

export function writeState(state: MockBookingState): void {
  window.localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(state));
}

/** Clears holds and one-shot failures so the next visit plays the scenario from the start. */
export function resetMockBooking(): void {
  writeState(initialState());
}

/** Plays a one-shot failure once per run; returns true the first time. */
export function playOnce(state: MockBookingState, key: string): boolean {
  if (state.played.includes(key)) return false;
  state.played.push(key);
  return true;
}

export function liveReservations(state: MockBookingState): StoredReservation[] {
  const now = Date.now();
  return state.reservations.filter((reservation) => reservation.expiresAt > now);
}

export function serverMeta(): ServerTimeMeta {
  return { server_time: new Date().toISOString() };
}

export function requireSession(sessionId: string): { event: EventDetailDto; sessionStartsAt: string } {
  const detail = findMockSessionDetail(sessionId);
  if (!detail || !["PUBLISHED", "COMPLETED", "CANCELLED"].includes(detail.event.status)) {
    throw new ApiError(API_ERROR_CODES.sessionNotFound, `Session ${sessionId} not found`, 404);
  }
  return { event: detail.event, sessionStartsAt: detail.session.starts_at };
}

function classOfZone(event: EventDetailDto, zoneId: string): string | null {
  return event.ticket_classes.find((item) => item.zones.some((zone) => zone.id === zoneId))?.id ?? null;
}

/** Seats of one zone as other buyers see them right now. */
function projectZoneSeats(
  event: EventDetailDto,
  sessionId: string,
  zoneId: string,
  state: MockBookingState,
): SeatDto[] {
  const seats = buildMockZoneSeats(sessionId, zoneId);
  const held = new Set(liveReservations(state).flatMap((reservation) => reservation.seatIds));
  const taken = new Set(state.takenSeatIds);
  const classId = classOfZone(event, zoneId);
  const isClassSoldOut = classId !== null && state.soldOutClassIds.includes(classId);

  if (readScenario() === "live-holds") {
    const elapsed = (Date.now() - state.startedAt) / 1000;
    const free = seats
      .filter((seat) => seat.status === "AVAILABLE" && !held.has(seat.id))
      .sort((a, b) => mockHash(`live:${a.id}`) - mockHash(`live:${b.id}`));
    const count = Math.min(Math.floor(elapsed / LIVE_HOLD_INTERVAL_S), Math.floor(free.length * LIVE_HOLD_MAX_SHARE));
    free.slice(0, count).forEach((seat) => taken.add(seat.id));
  }

  return seats.map((seat) => ({
    ...seat,
    status:
      seat.status === "UNAVAILABLE" || held.has(seat.id) || taken.has(seat.id) || isClassSoldOut
        ? "UNAVAILABLE"
        : "AVAILABLE",
  }));
}

function gaRemaining(classId: string, sessionId: string, state: MockBookingState): number {
  if (SOLD_OUT_CLASS_IDS.has(classId) || state.soldOutClassIds.includes(classId)) return 0;
  const held = liveReservations(state)
    .filter((reservation) => reservation.sessionId === sessionId)
    .flatMap((reservation) => reservation.gaItems)
    .filter((item) => item.ticketClassId === classId)
    .reduce((sum, item) => sum + item.quantity, 0);
  return Math.max(0, DEFAULT_GA_REMAINING - held);
}

function purchasedCount(state: MockBookingState): number {
  return readScenario() === "purchased-before" ? 2 : state.purchasedCount;
}

function toSummary(reservation: StoredReservation): ReservationSummaryDto {
  return {
    id: reservation.id,
    session_id: reservation.sessionId,
    expires_at: new Date(reservation.expiresAt).toISOString(),
  };
}

export function toReservationDto(event: EventDetailDto, reservation: StoredReservation): ReservationDto {
  const seatItems = reservation.seatIds.map((seatId) => {
    const [, zoneId = "", label = ""] = seatId.split(":");
    return {
      ticket_class_id: classOfZone(event, zoneId) ?? "",
      seat_id: seatId,
      seat_label: label,
      quantity: 1,
    };
  });
  return {
    id: reservation.id,
    session_id: reservation.sessionId,
    event_id: reservation.eventId,
    expires_at: new Date(reservation.expiresAt).toISOString(),
    items: [
      ...seatItems,
      ...reservation.gaItems.map((item) => ({
        ticket_class_id: item.ticketClassId,
        seat_id: null,
        seat_label: null,
        quantity: item.quantity,
      })),
    ],
  };
}

/** `active-reservation`: an earlier hold for the session, created on the first read of the run. */
function seedActiveReservation(event: EventDetailDto, sessionId: string, state: MockBookingState): void {
  if (readScenario() !== "active-reservation" || !playOnce(state, "active-reservation")) return;
  const gaClass = event.ticket_classes.find((item) => item.seat_type === "GA");
  const seatClass = event.ticket_classes.find((item) => item.seat_type === "NUMBERED");
  const zoneId = seatClass?.zones[0]?.id;
  const seatIds =
    !gaClass && zoneId
      ? projectZoneSeats(event, sessionId, zoneId, state)
          .filter((seat) => seat.status === "AVAILABLE")
          .slice(0, 2)
          .map((seat) => seat.id)
      : [];
  state.reservations.push({
    id: crypto.randomUUID(),
    sessionId,
    eventId: event.id,
    expiresAt: Date.now() + ACTIVE_RESERVATION_LEFT_MS,
    seatIds,
    gaItems: gaClass ? [{ ticketClassId: gaClass.id, quantity: 2 }] : [],
  });
}

/**
 * Mock of `GET /api/v1/event-sessions/{sessionId}/booking-context`.
 * @throws ApiError `CATALOG_SESSION_NOT_FOUND` (404), `GATEWAY_ADMISSION_REQUIRED` (403) for a
 *   waiting room event opened without an admission, or 503 in the `context-error` scenario
 */
export function mockGetSessionBooking(sessionId: string): ApiResponse<SessionBookingDto, ServerTimeMeta> {
  assertMockSession();
  if (readScenario() === "context-error") {
    throw new ApiError("BOOKING_UNAVAILABLE", "Mock booking context failure", 503);
  }
  const { event } = requireSession(sessionId);
  const session = event.sessions.find((item) => item.id === sessionId);
  if (!session) throw new ApiError(API_ERROR_CODES.sessionNotFound, `Session ${sessionId} not found`, 404);
  if (event.is_waiting_room_enabled && !hasMockAdmission(sessionId)) {
    throw new ApiError(API_ERROR_CODES.admissionRequired, "Waiting room admission required", 403);
  }

  const state = readState();
  seedActiveReservation(event, sessionId, state);
  writeState(state);

  const map = buildMockSeatMap(event, sessionId);
  const zoneSeats = new Map(
    (map?.zones ?? [])
      .filter((zone) => zone.type === "SEATED")
      .map((zone) => [zone.id, projectZoneSeats(event, sessionId, zone.id, state)]),
  );
  const freeSeats = (zoneId: string) =>
    zoneSeats.get(zoneId)?.filter((seat) => seat.status === "AVAILABLE").length ?? 0;

  const inventory: TicketInventoryDto[] = event.ticket_classes.map((item) => ({
    ticket_class_id: item.id,
    remaining_quantity:
      item.seat_type === "NUMBERED"
        ? item.zones.reduce((sum, zone) => sum + freeSeats(zone.id), 0)
        : gaRemaining(item.id, sessionId, state),
  }));
  const active = liveReservations(state).find((reservation) => reservation.eventId === event.id);

  return {
    data: {
      event: {
        id: event.id,
        slug: event.slug,
        name: event.name,
        venue_name: event.venue.name,
        status: event.status,
        is_sale_paused: event.is_sale_paused || state.isSalePaused,
        max_tickets_per_account: event.max_tickets_per_account,
      },
      session,
      ticket_classes: event.ticket_classes,
      inventory,
      seat_map: map && {
        ...map,
        zones: map.zones.map((zone) => ({
          ...zone,
          available_count:
            zone.type === "SEATED"
              ? freeSeats(zone.id)
              : (inventory.find((item) => item.ticket_class_id === classOfZone(event, zone.id))?.remaining_quantity ?? 0),
        })),
      },
      purchased_ticket_count: purchasedCount(state),
      active_reservation: active ? toSummary(active) : null,
    },
    meta: serverMeta(),
  };
}

/**
 * Mock of `GET /api/v1/event-sessions/{sessionId}/seats?zone_id=`.
 * @throws ApiError `CATALOG_SESSION_NOT_FOUND` (404)
 */
export function mockGetZoneSeats(sessionId: string, zoneId: string): ApiResponse<SeatDto[]> {
  assertMockSession();
  const { event } = requireSession(sessionId);
  return { data: projectZoneSeats(event, sessionId, zoneId, readState()), meta: {} };
}

export function fail(code: string, message: string, status: number, detail?: unknown): never {
  throw new ApiError(code, message, status, detail === undefined ? [] : [detail]);
}

/** Scenario failures played on the first hold of a run, before the regular checks. */
function playScenarioFailure(
  event: EventDetailDto,
  request: CreateReservationRequestDto,
  state: MockBookingState,
): void {
  const scenario = readScenario();
  if (scenario === "hold-error") fail("BOOKING_INTERNAL_ERROR", "Mock hold failure", 500);

  if (scenario === "seat-conflict" && request.seat_ids.length > 0 && playOnce(state, scenario)) {
    const seatId = request.seat_ids[0] ?? "";
    state.takenSeatIds.push(seatId);
    writeState(state);
    const detail: SeatUnavailableDetailDto = { seat_id: seatId, seat_label: seatId.split(":")[2] ?? seatId };
    fail(API_ERROR_CODES.seatUnavailable, "Seat taken", 409, detail);
  }

  if (scenario === "sold-out" && playOnce(state, scenario)) {
    const firstSeatZone = request.seat_ids[0]?.split(":")[1];
    const classId =
      request.ga_items[0]?.ticket_class_id ?? (firstSeatZone ? classOfZone(event, firstSeatZone) : null);
    if (classId) {
      state.soldOutClassIds.push(classId);
      writeState(state);
      const detail: SoldOutDetailDto = { ticket_class_id: classId, remaining_quantity: 0 };
      fail(API_ERROR_CODES.ticketsSoldOut, "Sold out", 409, detail);
    }
  }

  if (scenario === "account-limit" && playOnce(state, scenario)) {
    state.purchasedCount = event.max_tickets_per_account - 1;
    writeState(state);
    const detail: AccountLimitDetailDto = {
      max_tickets_per_account: event.max_tickets_per_account,
      purchased_ticket_count: state.purchasedCount,
    };
    fail(API_ERROR_CODES.accountLimitExceeded, "Account limit", 422, detail);
  }

  if (scenario === "sale-paused" && playOnce(state, scenario)) {
    state.isSalePaused = true;
    writeState(state);
    fail(API_ERROR_CODES.salePaused, "Sales paused", 409);
  }
}

/**
 * Mock of `POST /api/v1/reservations`: holds the seats and GA tickets for 10 minutes.
 * @throws ApiError `BOOKING_SEAT_UNAVAILABLE`, `BOOKING_TICKETS_SOLD_OUT`, `BOOKING_SALE_PAUSED`,
 *   `BOOKING_ACTIVE_RESERVATION_EXISTS` (409), `BOOKING_ACCOUNT_LIMIT_EXCEEDED` (422)
 */
export function mockCreateReservation(
  request: CreateReservationRequestDto,
): ApiResponse<ReservationDto, ServerTimeMeta> {
  assertMockSession();
  const { event } = requireSession(request.session_id);
  const state = readState();
  playScenarioFailure(event, request, state);

  if (event.is_sale_paused || state.isSalePaused) fail(API_ERROR_CODES.salePaused, "Sales paused", 409);
  if (liveReservations(state).some((reservation) => reservation.eventId === event.id)) {
    fail(API_ERROR_CODES.activeReservationExists, "Active reservation exists", 409);
  }

  const requested = request.seat_ids.length + request.ga_items.reduce((sum, item) => sum + item.quantity, 0);
  const purchased = purchasedCount(state);
  if (purchased + requested > event.max_tickets_per_account) {
    const detail: AccountLimitDetailDto = {
      max_tickets_per_account: event.max_tickets_per_account,
      purchased_ticket_count: purchased,
    };
    fail(API_ERROR_CODES.accountLimitExceeded, "Account limit", 422, detail);
  }

  for (const item of request.ga_items) {
    const remaining = gaRemaining(item.ticket_class_id, request.session_id, state);
    if (item.quantity > remaining) {
      const detail: SoldOutDetailDto = { ticket_class_id: item.ticket_class_id, remaining_quantity: remaining };
      fail(API_ERROR_CODES.ticketsSoldOut, "Not enough tickets", 409, detail);
    }
  }

  for (const seatId of request.seat_ids) {
    const zoneId = seatId.split(":")[1] ?? "";
    const seat = projectZoneSeats(event, request.session_id, zoneId, state).find((item) => item.id === seatId);
    if (!seat || seat.status !== "AVAILABLE") {
      const detail: SeatUnavailableDetailDto = { seat_id: seatId, seat_label: seat?.label ?? seatId };
      fail(API_ERROR_CODES.seatUnavailable, "Seat taken", 409, detail);
    }
  }

  const reservation: StoredReservation = {
    id: crypto.randomUUID(),
    sessionId: request.session_id,
    eventId: event.id,
    expiresAt: Date.now() + (readScenario() === "expiring" ? EXPIRING_HOLD_MS : HOLD_MS),
    seatIds: request.seat_ids,
    gaItems: request.ga_items.map((item) => ({ ticketClassId: item.ticket_class_id, quantity: item.quantity })),
  };
  state.reservations = [...liveReservations(state), reservation];
  writeState(state);
  return { data: toReservationDto(event, reservation), meta: serverMeta() };
}

/**
 * Mock of `GET /api/v1/reservations/{id}`.
 * @throws ApiError `BOOKING_RESERVATION_NOT_FOUND` (404) once the hold expired or was released
 */
export function mockGetReservation(reservationId: string): ApiResponse<ReservationDto, ServerTimeMeta> {
  assertMockSession();
  const reservation = liveReservations(readState()).find((item) => item.id === reservationId);
  if (!reservation) fail(API_ERROR_CODES.reservationNotFound, `Reservation ${reservationId} not found`, 404);
  const { event } = requireSession(reservation.sessionId);
  return { data: toReservationDto(event, reservation), meta: serverMeta() };
}

/** Mock of `DELETE /api/v1/reservations/{id}`: releases the hold at once; idempotent. */
export function mockReleaseReservation(reservationId: string): ApiResponse<null> {
  assertMockSession();
  const state = readState();
  state.reservations = liveReservations(state).filter((item) => item.id !== reservationId);
  writeState(state);
  return { data: null, meta: {} };
}

/**
 * First session of a mock event that has not started yet, for /dev/mock links.
 * @param slug `events.slug`
 * @param index session to pick among the upcoming ones (0 = nearest)
 */
export function findMockUpcomingSessionId(slug: string, index = 0): string | null {
  const now = Date.now();
  const detail = mockGetEventDetail(slug).data;
  const upcoming = detail.sessions.filter((session) => Date.parse(session.starts_at) > now);
  return upcoming[index]?.id ?? null;
}
