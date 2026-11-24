import type { CityDto, EventStatus, LocalizedTextDto, PublicLocalizedTextDto } from "./catalog";

// Gateway payload of `GET /api/v1/events/{slug}` (FR21). Fields mirror catalog-service
// `events` and `event_sessions`; fields marked "Assumed" are not described in docs/07-databases
// yet and are expected to be composed by the read side (booking inventory, identity, gateway).

/** Values of catalog-service `event_sessions.status`. */
export type EventSessionStatus = "SCHEDULED" | "CANCELLED" | "COMPLETED";

/** Assumed: ticket availability of one session, computed from booking inventory. */
export type SessionAvailability = "AVAILABLE" | "LOW_STOCK" | "SOLD_OUT";

/** Values of catalog-service `events.ticketClasses[].seatType`. */
export type SeatType = "NUMBERED" | "GA";

/** Discount kinds, same values as booking-service `vouchers.discount_type`. */
export type DiscountType = "PERCENTAGE" | "FIXED_AMOUNT";

export interface EventSessionDto {
  id: string;
  session_no: number;
  /** UTC ISO 8601. */
  starts_at: string;
  ends_at: string;
  status: EventSessionStatus;
  /** Assumed field. */
  availability: SessionAvailability;
}

/**
 * Assumed: early-bird price of a ticket class (discount-promotion-business 1.1), present only
 * while configured. Either bound may be null when the offer is limited by the other one only.
 */
export interface EarlyBirdOfferDto {
  /** VND integer. */
  price: number;
  /** UTC ISO 8601; the offer ends at this instant. */
  ends_at: string | null;
  /** Early-bird tickets left at this price. */
  remaining_quantity: number | null;
}

/** Assumed: group discount of a ticket class (discount-promotion-business 1.3). */
export interface GroupDiscountDto {
  /** Minimum tickets of this class in one order. */
  min_quantity: number;
  discount_type: DiscountType;
  /** Percent for `PERCENTAGE`, VND integer for `FIXED_AMOUNT`. */
  discount_value: number;
}

export interface TicketClassDto {
  id: string;
  name: LocalizedTextDto;
  /** Listed price, VND integer. */
  price: number;
  seat_type: SeatType;
  /** `zones[]` ids resolved to the zone names of the seat map (`seat_maps.zones[].name`). */
  zones: { id: string; name: string }[];
  max_per_order: number;
  sale_start_at: string;
  sale_end_at: string;
  early_bird: EarlyBirdOfferDto | null;
  group_discount: GroupDiscountDto | null;
}

/**
 * Assumed structure of `events.refundPolicy`: the template the organizer picked
 * (pricing-fee-business 5.1). Each tier refunds `refund_percent` when the buyer asks at
 * least `min_days_before` days before the show; later requests get no refund.
 */
export type RefundPolicyDto =
  | { type: "NO_REFUND" }
  | { type: "TIME_BASED"; tiers: { min_days_before: number; refund_percent: number }[] };

/** Assumed: public profile of the owning organization (identity-service `organizations`). */
export interface EventOrganizerDto {
  id: string;
  display_name: string;
  logo_url: string | null;
  description: string | null;
}

export interface EventDetailDto {
  id: string;
  slug: string;
  name: LocalizedTextDto;
  category: { id: string; slug: string; name: LocalizedTextDto };
  venue: {
    name: LocalizedTextDto;
    city: CityDto;
    address: LocalizedTextDto;
    location: { type: "Point"; coordinates: [longitude: number, latitude: number] };
  };
  /** HTML written by the organizer; never rendered as markup without sanitizing. */
  description: LocalizedTextDto;
  banner_url: string;
  sale_start_at: string;
  sale_end_at: string;
  status: EventStatus;
  is_sale_paused: boolean;
  min_price: number;
  max_price: number;
  rules: LocalizedTextDto;
  refund_policy: RefundPolicyDto;
  faqs: { question: LocalizedTextDto; answer: LocalizedTextDto }[];
  ticket_classes: TicketClassDto[];
  sessions: EventSessionDto[];
  organizer: EventOrganizerDto;
  /** Assumed: per-account ticket limit for the event (booking-reservation-business 2.1, 2 to 4). */
  max_tickets_per_account: number;
  /** Assumed: the gateway queues buyers in the virtual waiting room before booking. */
  is_waiting_room_enabled: boolean;
  /**
   * Assumed: the organizer requires strict identity control, so checkout asks for the attendee's
   * CCCD number (booking-reservation-business 2.3).
   */
  is_identity_check_required: boolean;
  /** `events.cancellation`, null unless cancelled; the announcement is a single-language text. */
  cancellation: { cancelled_at: string; announcement_text: string } | null;
}

/** Payload of `GET /api/v1/events/{slug}` (catalog `PublicEventDetailResponse`). */
export interface PublicEventDetailDto {
  id: string;
  slug: string;
  name: PublicLocalizedTextDto;
  category: { id: string; slug: string; name: PublicLocalizedTextDto } | null;
  venue: {
    name: PublicLocalizedTextDto;
    city: { code: string; name: PublicLocalizedTextDto };
    address: PublicLocalizedTextDto;
    location: { type: "Point"; coordinates: [longitude: number, latitude: number] };
  };
  description: PublicLocalizedTextDto | null;
  bannerUrl: string | null;
  saleStartAt: string | null;
  saleEndAt: string | null;
  status: EventStatus;
  salePaused: boolean;
  minPrice: number | null;
  maxPrice: number | null;
  rules: PublicLocalizedTextDto | null;
  refundPolicy: {
    type: "NON_REFUNDABLE" | "TIERED";
    tiers: { minHoursBeforeSession: number; refundRateBp: number }[];
  } | null;
  faqs: { question: PublicLocalizedTextDto; answer: PublicLocalizedTextDto }[];
  ticketTypes: {
    id: string;
    name: PublicLocalizedTextDto;
    price: number;
    seatType: SeatType;
    zones: { id: string; name: string | null }[];
    maxPerOrder: number;
    saleStartAt: string;
    saleEndAt: string;
    priceTiers: { id: string; type: "TIME" | "QUANTITY"; price: number; startsAt: string | null; endsAt: string | null; quantity: number | null }[];
    groupDiscount: { minQuantity: number; discountType: DiscountType; discountRateBp: number | null; discountAmount: number | null } | null;
  }[];
  sessions: { id: string; sessionNo: number; startsAt: string; endsAt: string; status: EventSessionStatus }[];
  salesPolicy: { maxTicketsPerAccount: number | null; waitingRoomEnabled: boolean; recipientIdentityRequired: boolean };
  cancellation: { cancelledAt: string; announcementText: string } | null;
}

export interface EventSession {
  id: string;
  startsAt: string;
  endsAt: string;
  status: EventSessionStatus;
  /** "UNKNOWN" while the catalog answers alone: inventory belongs to booking. */
  availability: SessionAvailability | "UNKNOWN";
}

export interface TicketClass {
  id: string;
  name: string;
  zoneNames: string[];
  /** `seat_maps.zones[].id` this class sells, in the same order as `zoneNames`. */
  zoneIds: string[];
  seatType: SeatType;
  maxPerOrder: number;
  /** UTC ISO 8601 sale window of the class. */
  saleStartAt: string;
  saleEndAt: string;
  listPrice: number;
  earlyBird: { price: number; endsAt: string | null; remainingQuantity: number | null } | null;
  groupDiscount: { minQuantity: number; type: DiscountType; value: number } | null;
}

export type RefundPolicy =
  | { type: "NO_REFUND" }
  | { type: "TIME_BASED"; tiers: { minDaysBefore: number; refundPercent: number }[] };

/** Event detail localized for the current UI language. */
export interface EventDetail {
  id: string;
  slug: string;
  name: string;
  categoryName: string;
  venue: {
    name: string;
    cityName: string;
    address: string;
    latitude: number;
    longitude: number;
  };
  descriptionHtml: string;
  /** Language the organizer wrote the content in, when it has no translation to the reader's language. */
  untranslatedLang?: "vi" | "en" | null;
  bannerUrl: string;
  saleStartAt: string;
  saleEndAt: string;
  status: EventStatus;
  isSalePaused: boolean;
  minPrice: number;
  maxPrice: number;
  rules: string;
  refundPolicy: RefundPolicy;
  faqs: { question: string; answer: string }[];
  ticketClasses: TicketClass[];
  sessions: EventSession[];
  /** Null while the public event API does not expose the organizer. */
  organizer: { name: string; logoUrl: string | null; description: string | null } | null;
  /** Null when the platform default applies; its value is not public. */
  maxTicketsPerAccount: number | null;
  isWaitingRoomEnabled: boolean;
  cancellationNotice: string | null;
}
