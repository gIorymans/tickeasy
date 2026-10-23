import { ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import type { EventSummaryDto, LocalizedTextDto } from "@/types/catalog";
import type {
  EventDetailDto,
  EventOrganizerDto,
  EventSessionDto,
  RefundPolicyDto,
  SessionAvailability,
  TicketClassDto,
} from "@/types/event-detail";
import {
  CITIES,
  failIfScenarioError,
  findMockEventSummary,
  listMockEventSlugs,
  MEDIA_BASE_URL,
} from "./catalog.mock";

// Event detail mocks built on top of the list mocks, so a row opened from Home or Search
// shows the same name, venue, banner and sale state. Scenarios worth reviewing:
// - dem-nhac-trinh-cong-son-2026: normal event, 3 sessions, early-bird price until 20/10, refund table
// - trien-lam-anh-di-san-hoi-an: 20 sessions grouped by month, low stock, sold out and cancelled sessions
// - kich-noi-tieng-chuong-chieu: 12 sessions, every one sold out
// - hoi-thao-chuyen-doi-so-mien-trung: sales paused by the organizer
// - le-hoi-am-thuc-pho-co: cancelled event with the organizer announcement
// - dem-nhac-mua-he-2026: completed event (detail only) whose banner URL is broken
// - hoi-nghi-khoi-nghiep-sai-gon: sales open at 10:00, 20/10; "23 early-bird tickets left"
// - concert-rock-mua-thu, vong-chung-ket-bong-ro-quoc-gia: group discounts (percent, fixed amount)
// - vong-chung-ket-bong-ro-quoc-gia, liveshow-ky-niem-20-nam-ca-hat: checkout asks for the CCCD number
// - trien-lam-anh-di-san-hoi-an: a 0 ₫ child ticket next to the paid admission
// - giai-chay-dem-ha-noi-2026: single session, no refund
// - liveshow-ky-niem-20-nam-ca-hat: virtual waiting room, 2 tickets per account
// - dem-nhac-acoustic-cuoi-tuan: no banner
// - dem-jazz-ho-tay: ticket classes on sale, sale ended, not open yet and (in booking) sold out

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

function shiftIso(isoUtc: string, offsetMs: number): string {
  return new Date(Date.parse(isoUtc) + offsetMs).toISOString().replace(".000Z", "Z");
}

interface VenueExtra {
  address: LocalizedTextDto;
  /** `[longitude, latitude]`, GeoJSON order. */
  coordinates: [number, number];
}

const VENUES: Record<string, VenueExtra> = {
  "dem-nhac-trinh-cong-son-2026": {
    address: { vi: "7 Công trường Lam Sơn, phường Sài Gòn", en: "7 Lam Son Square, Sai Gon Ward" },
    coordinates: [106.7031, 10.7766],
  },
  "giai-chay-dem-ha-noi-2026": {
    address: { vi: "Đường Đinh Tiên Hoàng, phường Hoàn Kiếm", en: "Dinh Tien Hoang Street, Hoan Kiem Ward" },
    coordinates: [105.8524, 21.0287],
  },
  "liveshow-ky-niem-20-nam-ca-hat": {
    address: { vi: "360D Bến Vân Đồn, phường Vĩnh Hội", en: "360D Ben Van Don, Vinh Hoi Ward" },
    coordinates: [106.696, 10.76],
  },
  "kich-noi-tieng-chuong-chieu": {
    address: { vi: "Số 1 Tràng Tiền, phường Hoàn Kiếm", en: "1 Trang Tien Street, Hoan Kiem Ward" },
    coordinates: [105.8566, 21.0249],
  },
  "hoi-thao-chuyen-doi-so-mien-trung": {
    address: { vi: "107 Võ Nguyên Giáp, phường Ngũ Hành Sơn", en: "107 Vo Nguyen Giap, Ngu Hanh Son Ward" },
    coordinates: [108.247, 16.048],
  },
  "le-hoi-am-thuc-pho-co": {
    address: { vi: "Phố Hàng Khay, phường Hoàn Kiếm", en: "Hang Khay Street, Hoan Kiem Ward" },
    coordinates: [105.852, 21.031],
  },
  "trien-lam-anh-di-san-hoi-an": {
    address: { vi: "24 Trần Phú, phường Hải Châu", en: "24 Tran Phu Street, Hai Chau Ward" },
    coordinates: [108.223, 16.076],
  },
  "concert-rock-mua-thu": {
    address: { vi: "202 Hoàng Văn Thụ, phường Tân Sơn Hòa", en: "202 Hoang Van Thu, Tan Son Hoa Ward" },
    coordinates: [106.664, 10.8],
  },
  "vong-chung-ket-bong-ro-quoc-gia": {
    address: { vi: "1 Lữ Gia, phường Phú Thọ", en: "1 Lu Gia Street, Phu Tho Ward" },
    coordinates: [106.656, 10.77],
  },
  "nhac-kich-chuyen-tinh-ben-song-han": {
    address: { vi: "35 Hùng Vương, phường Hải Châu", en: "35 Hung Vuong Street, Hai Chau Ward" },
    coordinates: [108.22, 16.068],
  },
  "dem-jazz-ho-tay": {
    address: { vi: "Số 1 Tràng Tiền, phường Cửa Nam", en: "1 Trang Tien Street, Cua Nam Ward" },
    coordinates: [105.8576, 21.0245],
  },
  "hoi-nghi-khoi-nghiep-sai-gon": {
    address: { vi: "8 Nguyễn Bỉnh Khiêm, phường Sài Gòn", en: "8 Nguyen Binh Khiem, Sai Gon Ward" },
    coordinates: [106.704, 10.788],
  },
  "le-hoi-phao-hoa-quoc-te-da-nang": {
    address: { vi: "Đường Bạch Đằng, phường Hải Châu", en: "Bach Dang Street, Hai Chau Ward" },
    coordinates: [108.225, 16.07],
  },
  "dem-nhac-acoustic-cuoi-tuan": {
    address: { vi: "112 Lê Lai, phường Bến Thành", en: "112 Le Lai Street, Ben Thanh Ward" },
    coordinates: [106.695, 10.77],
  },
};

/** Mock organizer logos are generated images served from `public/mocks/organizers/`. */
const ORGANIZER_LOGO_BASE_URL = "/mocks/organizers";

// thuDo has no logo, so the page is also checked without one.
const ORGANIZERS = {
  anhDuong: {
    id: "8c1d2e3f-0a4b-4c5d-9e6f-7a8b9c0d1e01",
    display_name: "Công ty Sự kiện Ánh Dương",
    logo_url: `${ORGANIZER_LOGO_BASE_URL}/anh-duong.png`,
    description:
      "Đơn vị tổ chức hòa nhạc và đêm nhạc tại TP. Hồ Chí Minh từ năm 2012, phối hợp với các nhà hát và dàn nhạc trong nước.",
  },
  songHan: {
    id: "8c1d2e3f-0a4b-4c5d-9e6f-7a8b9c0d1e02",
    display_name: "Trung tâm Văn hóa Sông Hàn",
    logo_url: `${ORGANIZER_LOGO_BASE_URL}/song-han.png`,
    description: "Tổ chức triển lãm, hội thảo và chương trình nghệ thuật tại Đà Nẵng.",
  },
  thuDo: {
    id: "8c1d2e3f-0a4b-4c5d-9e6f-7a8b9c0d1e03",
    display_name: "Hội Thể thao và Văn hóa Thủ Đô",
    logo_url: null,
    description: null,
  },
} satisfies Record<string, EventOrganizerDto>;

const DEFAULT_REFUND_POLICY: RefundPolicyDto = {
  type: "TIME_BASED",
  tiers: [
    { min_days_before: 14, refund_percent: 70 },
    { min_days_before: 7, refund_percent: 50 },
  ],
};

const DEFAULT_RULES: LocalizedTextDto = {
  vi: "Mỗi vé dùng cho một người và chỉ được soát một lần.\nTrẻ em dưới 7 tuổi không được vào khu vực khán đài.\nKhông mang đồ ăn, thức uống và vật dụng dễ cháy vào khu vực sự kiện.\nBan tổ chức có quyền từ chối người tham dự vi phạm quy định.",
  en: "Each ticket admits one person and can be scanned once.\nChildren under 7 are not admitted to the seating area.\nFood, drinks and flammable items are not allowed inside the venue.\nThe organizer may refuse entry to attendees who break these rules.",
};

const DEFAULT_FAQS: EventDetailDto["faqs"] = [
  {
    question: { vi: "Mấy giờ mở cổng soát vé?", en: "When do the gates open?" },
    answer: {
      vi: "Cổng mở trước giờ diễn 60 phút. Mã QR trên vé mở trước giờ diễn 24 giờ.",
      en: "Gates open 60 minutes before the show. The ticket QR code becomes available 24 hours before the show.",
    },
  },
  {
    question: { vi: "Tôi có thể đổi tên người tham dự không?", en: "Can I change the attendee name?" },
    answer: {
      vi: "Thông tin người nhận vé được ghi khi đặt vé và không đổi được sau khi thanh toán.",
      en: "Recipient details are recorded at checkout and cannot be changed after payment.",
    },
  },
  {
    question: { vi: "Có chỗ gửi xe không?", en: "Is there parking?" },
    answer: {
      vi: "Có bãi gửi xe máy và ô tô cạnh địa điểm, thu phí theo quy định của bãi.",
      en: "Motorbike and car parking is available next to the venue at the operator's rates.",
    },
  },
];

function describeEvent(summary: EventSummaryDto): LocalizedTextDto {
  return {
    vi: `<p><strong>${summary.name.vi}</strong> diễn ra tại ${summary.venue.name.vi}, ${summary.venue.city.name.vi}.</p><p>Chương trình kéo dài khoảng 3 giờ, có nghỉ giữa giờ 15 phút.</p><ul><li>Khán giả vào cổng bằng mã QR trên ứng dụng hoặc email xác nhận.</li><li>Ban tổ chức sẽ thông báo hướng dẫn vào cổng trước giờ diễn 24 giờ.</li></ul>`,
    en: `<p><strong>${summary.name.en}</strong> takes place at ${summary.venue.name.en}, ${summary.venue.city.name.en}.</p><p>The programme runs for about 3 hours with a 15-minute interval.</p><ul><li>Attendees enter with the QR code in the app or the confirmation email.</li><li>The organizer will send entry instructions 24 hours before the show.</li></ul>`,
  };
}

interface SessionPlan {
  count: number;
  intervalDays: number;
  /** Availability per session index; every other session uses the default. */
  availabilityAt?: Record<number, SessionAvailability>;
  cancelledAt?: number[];
}

function buildSessions(summary: EventSummaryDto, plan: SessionPlan): EventSessionDto[] {
  const firstStartsAt = summary.next_session?.starts_at;
  if (!firstStartsAt) return [];
  const defaultAvailability: SessionAvailability =
    summary.availability === "SOLD_OUT" ? "SOLD_OUT" : "AVAILABLE";
  return Array.from({ length: plan.count }, (_, index) => {
    const startsAt = shiftIso(firstStartsAt, index * plan.intervalDays * DAY_MS);
    return {
      id: index === 0 ? summary.next_session?.id ?? `${summary.id}-s1` : `${summary.id}-s${index + 1}`,
      session_no: index + 1,
      starts_at: startsAt,
      ends_at: shiftIso(startsAt, 3 * HOUR_MS),
      status: plan.cancelledAt?.includes(index) ? "CANCELLED" : "SCHEDULED",
      availability: plan.availabilityAt?.[index] ?? defaultAvailability,
    };
  });
}

function ticketClass(
  id: string,
  name: LocalizedTextDto,
  price: number,
  options: Partial<
    Pick<
      TicketClassDto,
      "seat_type" | "zones" | "early_bird" | "group_discount" | "max_per_order" | "sale_start_at" | "sale_end_at"
    >
  > = {},
): TicketClassDto {
  return {
    id,
    name,
    price,
    seat_type: options.seat_type ?? "GA",
    zones: options.zones ?? [],
    max_per_order: options.max_per_order ?? 4,
    sale_start_at: options.sale_start_at ?? "2026-09-01T03:00:00Z",
    sale_end_at: options.sale_end_at ?? "2026-12-31T16:59:59Z",
    early_bird: options.early_bird ?? null,
    group_discount: options.group_discount ?? null,
  };
}

function defaultTicketClasses(summary: EventSummaryDto): TicketClassDto[] {
  return [
    ticketClass(`${summary.id}-tc1`, { vi: "Phổ thông", en: "Standard" }, summary.min_price, {
      zones: [{ id: "ZONE_GA", name: "B" }],
    }),
    ticketClass(`${summary.id}-tc2`, { vi: "VIP", en: "VIP" }, summary.min_price * 2, {
      seat_type: "NUMBERED",
      zones: [{ id: "ZONE_VIP", name: "A" }],
    }),
  ];
}

type DetailOverrides = Partial<Omit<EventDetailDto, "sessions">> & { sessionPlan?: SessionPlan };

function buildDetail(summary: EventSummaryDto, overrides: DetailOverrides = {}): EventDetailDto {
  const { sessionPlan, ...fields } = overrides;
  const venue = VENUES[summary.slug];
  if (!venue) throw new Error(`Missing mock venue for ${summary.slug}`);
  const sessions = buildSessions(
    summary,
    sessionPlan ?? { count: summary.upcoming_session_count, intervalDays: 1 },
  );
  const classes = fields.ticket_classes ?? defaultTicketClasses(summary);
  const prices = classes.map((item) => item.price);

  return {
    id: summary.id,
    slug: summary.slug,
    name: summary.name,
    category: summary.category,
    venue: {
      name: summary.venue.name,
      city: summary.venue.city,
      address: venue.address,
      location: { type: "Point", coordinates: venue.coordinates },
    },
    description: describeEvent(summary),
    banner_url: summary.banner_url,
    sale_start_at: "2026-09-01T03:00:00Z",
    sale_end_at: sessions.at(-1)?.starts_at ?? "2026-12-31T16:59:59Z",
    status: summary.status,
    is_sale_paused: summary.is_sale_paused,
    min_price: Math.min(...prices),
    max_price: Math.max(...prices),
    rules: DEFAULT_RULES,
    refund_policy: DEFAULT_REFUND_POLICY,
    faqs: DEFAULT_FAQS,
    organizer: ORGANIZERS.anhDuong,
    max_tickets_per_account: 4,
    is_waiting_room_enabled: false,
    is_identity_check_required: false,
    cancellation: null,
    ...fields,
    ticket_classes: classes,
    sessions,
  };
}

/** Per-event overrides on top of the defaults. */
const OVERRIDES: Record<string, (summary: EventSummaryDto) => DetailOverrides> = {
  "dem-nhac-trinh-cong-son-2026": (summary) => ({
    sessionPlan: { count: 3, intervalDays: 1, availabilityAt: { 1: "LOW_STOCK" } },
    ticket_classes: [
      ticketClass(`${summary.id}-tc1`, { vi: "Ghế hạng C", en: "Seat class C" }, 350_000, {
        seat_type: "NUMBERED",
        zones: [{ id: "ZONE_BALCONY", name: "C" }],
      }),
      ticketClass(`${summary.id}-tc2`, { vi: "Ghế hạng B", en: "Seat class B" }, 600_000, {
        seat_type: "NUMBERED",
        zones: [{ id: "ZONE_STALLS_REAR", name: "B" }],
        // Ends at 23:59:59 on 20/10 in Asia/Ho_Chi_Minh.
        early_bird: { price: 480_000, ends_at: "2026-10-20T16:59:59Z", remaining_quantity: null },
      }),
      ticketClass(`${summary.id}-tc3`, { vi: "Ghế hạng A", en: "Seat class A" }, 1_200_000, {
        seat_type: "NUMBERED",
        zones: [
          { id: "ZONE_STALLS_FRONT", name: "A1" },
          { id: "ZONE_BOX", name: "A2" },
        ],
      }),
    ],
  }),
  "giai-chay-dem-ha-noi-2026": () => ({
    organizer: ORGANIZERS.thuDo,
    refund_policy: { type: "NO_REFUND" },
    faqs: [],
  }),
  "liveshow-ky-niem-20-nam-ca-hat": (summary) => ({
    is_waiting_room_enabled: true,
    is_identity_check_required: true,
    max_tickets_per_account: 2,
    sessionPlan: { count: 1, intervalDays: 1, availabilityAt: { 0: "LOW_STOCK" } },
    ticket_classes: [
      ticketClass(`${summary.id}-tc1`, { vi: "Diamond", en: "Diamond" }, 10_000_000, {
        seat_type: "NUMBERED",
        zones: [{ id: "ZONE_DIAMOND", name: "Diamond" }],
        max_per_order: 2,
      }),
    ],
  }),
  "kich-noi-tieng-chuong-chieu": () => ({
    sessionPlan: { count: 12, intervalDays: 7 },
    organizer: ORGANIZERS.thuDo,
  }),
  "hoi-thao-chuyen-doi-so-mien-trung": () => ({
    organizer: ORGANIZERS.songHan,
  }),
  "le-hoi-am-thuc-pho-co": () => ({
    organizer: ORGANIZERS.thuDo,
    cancellation: {
      cancelled_at: "2026-10-15T02:00:00Z",
      announcement_text:
        "Do ảnh hưởng của mưa bão, ban tổ chức hủy toàn bộ các ngày lễ hội. Người mua vé sẽ được hoàn tiền tự động qua MoMo.",
    },
  }),
  "trien-lam-anh-di-san-hoi-an": (summary) => ({
    organizer: ORGANIZERS.songHan,
    sessionPlan: {
      count: 20,
      intervalDays: 3,
      availabilityAt: { 1: "LOW_STOCK", 2: "SOLD_OUT", 9: "SOLD_OUT" },
      cancelledAt: [4],
    },
    ticket_classes: [
      ticketClass(`${summary.id}-tc1`, { vi: "Vé vào cửa", en: "Admission" }, 120_000),
      // Booking step 2: an order of these tickets only costs 0 ₫, so no voucher applies.
      ticketClass(`${summary.id}-tc2`, { vi: "Vé trẻ em dưới 6 tuổi", en: "Child under 6" }, 0, {
        max_per_order: 2,
      }),
    ],
  }),
  "concert-rock-mua-thu": (summary) => ({
    ticket_classes: [
      ticketClass(`${summary.id}-tc1`, { vi: "Vé đứng", en: "Standing" }, 650_000, {
        zones: [{ id: "ZONE_STANDING", name: "GA" }],
        group_discount: { min_quantity: 4, discount_type: "PERCENTAGE", discount_value: 10 },
      }),
      ticketClass(`${summary.id}-tc2`, { vi: "Fanzone", en: "Fanzone" }, 1_200_000, {
        zones: [{ id: "ZONE_FANZONE", name: "Fanzone" }],
      }),
    ],
  }),
  "vong-chung-ket-bong-ro-quoc-gia": (summary) => ({
    organizer: ORGANIZERS.thuDo,
    is_identity_check_required: true,
    ticket_classes: [
      ticketClass(`${summary.id}-tc1`, { vi: "Khán đài B", en: "Stand B" }, 150_000, {
        zones: [{ id: "ZONE_STAND_B", name: "B" }],
        group_discount: { min_quantity: 4, discount_type: "FIXED_AMOUNT", discount_value: 100_000 },
      }),
      ticketClass(`${summary.id}-tc2`, { vi: "Khán đài A", en: "Stand A" }, 300_000, {
        seat_type: "NUMBERED",
        zones: [{ id: "ZONE_STAND_A", name: "A" }],
      }),
    ],
  }),
  // Booking step 1: every ticket class state next to numbered seats. The table class is sold
  // out in the booking mock inventory.
  "dem-jazz-ho-tay": (summary) => ({
    ticket_classes: [
      ticketClass(`${summary.id}-tc1`, { vi: "Vé đứng", en: "Standing" }, 450_000, {
        zones: [{ id: "ZONE_STANDING", name: "Khu đứng" }],
      }),
      ticketClass(`${summary.id}-tc2`, { vi: "Vé đứng mở bán sớm", en: "Early standing" }, 450_000, {
        zones: [{ id: "ZONE_STANDING", name: "Khu đứng" }],
        // Sales of this class ended at 23:59:59 on 10/10 in Asia/Ho_Chi_Minh.
        sale_end_at: "2026-10-10T16:59:59Z",
      }),
      ticketClass(`${summary.id}-tc3`, { vi: "Vé phút chót", en: "Last-minute" }, 500_000, {
        zones: [{ id: "ZONE_STANDING", name: "Khu đứng" }],
        // Opens at 10:00 on 28/10 in Asia/Ho_Chi_Minh.
        sale_start_at: "2026-10-28T03:00:00Z",
      }),
      ticketClass(`${summary.id}-tc4`, { vi: "Bàn tròn 4 người", en: "Table for four" }, 1_200_000, {
        zones: [{ id: "ZONE_TABLE", name: "Khu bàn" }],
      }),
      ticketClass(`${summary.id}-tc5`, { vi: "Ghế VIP", en: "VIP seat" }, 900_000, {
        seat_type: "NUMBERED",
        zones: [{ id: "ZONE_VIP", name: "VIP" }],
      }),
    ],
  }),
  "hoi-nghi-khoi-nghiep-sai-gon": (summary) => ({
    // Sales open at 10:00 on 20/10 in Asia/Ho_Chi_Minh.
    sale_start_at: "2026-10-20T03:00:00Z",
    organizer: ORGANIZERS.songHan,
    ticket_classes: [
      ticketClass(`${summary.id}-tc1`, { vi: "Vé tiêu chuẩn", en: "Standard pass" }, 990_000),
      ticketClass(`${summary.id}-tc2`, { vi: "Vé VIP", en: "VIP pass" }, 2_500_000, {
        zones: [{ id: "ZONE_VIP", name: "VIP" }],
        early_bird: { price: 1_990_000, ends_at: null, remaining_quantity: 23 },
      }),
    ],
  }),
};

/** Completed event that only exists in the detail mock (no upcoming session to list). */
const COMPLETED_EVENT: EventDetailDto = {
  id: "6711b2e0d3c2b4e5f6070099",
  slug: "dem-nhac-mua-he-2026",
  name: { vi: "Đêm nhạc mùa hè 2026", en: "Summer music night 2026" },
  category: {
    id: "6710a1f0c2b1a3d4e5f60001",
    slug: "am-nhac",
    name: { vi: "Âm nhạc", en: "Music" },
  },
  venue: {
    name: { vi: "Nhà hát Lớn Hà Nội", en: "Hanoi Opera House" },
    city: CITIES.HN,
    address: { vi: "Số 1 Tràng Tiền, phường Cửa Nam", en: "1 Trang Tien Street, Cua Nam Ward" },
    location: { type: "Point", coordinates: [105.8576, 21.0245] },
  },
  description: {
    vi: "<p>Đêm nhạc mùa hè đã diễn ra trong hai tối tháng 8 năm 2026.</p>",
    en: "<p>The summer music night took place on two evenings in August 2026.</p>",
  },
  // Points to a file that does not exist, to exercise the broken-banner fallback.
  banner_url: `${MEDIA_BASE_URL}/dem-nhac-mua-he-2026.jpg`,
  sale_start_at: "2026-07-01T03:00:00Z",
  sale_end_at: "2026-08-15T12:00:00Z",
  status: "COMPLETED",
  is_sale_paused: false,
  min_price: 300_000,
  max_price: 800_000,
  rules: DEFAULT_RULES,
  refund_policy: DEFAULT_REFUND_POLICY,
  faqs: [],
  ticket_classes: [
    ticketClass("6711b2e0d3c2b4e5f6070099-tc1", { vi: "Phổ thông", en: "Standard" }, 300_000),
    ticketClass("6711b2e0d3c2b4e5f6070099-tc2", { vi: "VIP", en: "VIP" }, 800_000),
  ],
  sessions: [
    {
      id: "6711b2e0d3c2b4e5f6070099-s1",
      session_no: 1,
      starts_at: "2026-08-14T12:30:00Z",
      ends_at: "2026-08-14T15:00:00Z",
      status: "COMPLETED",
      availability: "SOLD_OUT",
    },
    {
      id: "6711b2e0d3c2b4e5f6070099-s2",
      session_no: 2,
      starts_at: "2026-08-15T12:30:00Z",
      ends_at: "2026-08-15T15:00:00Z",
      status: "COMPLETED",
      availability: "AVAILABLE",
    },
  ],
  organizer: ORGANIZERS.anhDuong,
  max_tickets_per_account: 4,
  is_waiting_room_enabled: false,
  is_identity_check_required: false,
  cancellation: null,
};

/**
 * Mock of `GET /api/v1/events/{slug}`.
 * @throws ApiError `CATALOG_EVENT_NOT_FOUND` (404) for an unknown slug
 */
/** The ended event as a list item (no upcoming session), for admin lists (TASK 16). */
export function mockCompletedEventSummary(): EventSummaryDto {
  return {
    id: COMPLETED_EVENT.id,
    slug: COMPLETED_EVENT.slug,
    name: COMPLETED_EVENT.name,
    category: COMPLETED_EVENT.category,
    venue: { name: COMPLETED_EVENT.venue.name, city: COMPLETED_EVENT.venue.city },
    banner_url: COMPLETED_EVENT.banner_url,
    status: COMPLETED_EVENT.status,
    is_sale_paused: COMPLETED_EVENT.is_sale_paused,
    is_featured: false,
    min_price: COMPLETED_EVENT.min_price,
    availability: "AVAILABLE",
    next_session: null,
    upcoming_session_count: 0,
  };
}

/** Display name of the organization that owns event `slug`, for admin lists (TASK 16). */
export function mockEventOrganizerName(slug: string): string {
  if (slug === COMPLETED_EVENT.slug) return COMPLETED_EVENT.organizer.display_name;
  const summary = findMockEventSummary(slug);
  if (!summary) return "";
  const overrides = OVERRIDES[slug]?.(summary) ?? {};
  return (overrides.organizer ?? ORGANIZERS.anhDuong).display_name;
}

export function mockGetEventDetail(slug: string): ApiResponse<EventDetailDto> {
  failIfScenarioError();
  if (slug === COMPLETED_EVENT.slug) return { data: COMPLETED_EVENT, meta: {} };
  const summary = findMockEventSummary(slug);
  if (!summary) {
    throw new ApiError("CATALOG_EVENT_NOT_FOUND", `Event ${slug} not found`, 404);
  }
  const overrides = OVERRIDES[slug]?.(summary) ?? {};
  return { data: buildDetail(summary, overrides), meta: {} };
}

/**
 * Event and session of a mock session id, for mocks keyed by session (waiting room, booking).
 * @returns null when no mock event has this session
 */
export function findMockSessionDetail(
  sessionId: string,
): { event: EventDetailDto; session: EventSessionDto } | null {
  for (const slug of [...listMockEventSlugs(), COMPLETED_EVENT.slug]) {
    const event = mockGetEventDetail(slug).data;
    const session = event.sessions.find((item) => item.id === sessionId);
    if (session) return { event, session };
  }
  return null;
}
