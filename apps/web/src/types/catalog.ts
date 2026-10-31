/** Multilingual text as stored by catalog-service (`{ vi, en }`). */
export interface LocalizedTextDto {
  vi: string;
  en: string;
}

/** Values of catalog-service `events.status`. */
export type EventStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "PUBLISHED"
  | "COMPLETED"
  | "CANCELLED";

/**
 * Ticket availability computed by the read side from booking inventory.
 * Not part of the catalog `events` document; assumed to be added to the list payload.
 */
export type EventAvailability = "AVAILABLE" | "SOLD_OUT";

/** Gateway payload for one category (mirrors catalog `categories`). */
export interface CategoryDto {
  id: string;
  slug: string;
  name: LocalizedTextDto;
  display_order: number;
  is_active: boolean;
}

/** Gateway payload for one city that has published events (mirrors `events.venue.city`). */
export interface CityDto {
  code: string;
  name: LocalizedTextDto;
}

/** Gateway payload for one event in a list (subset of catalog `events` plus session summary). */
export interface EventSummaryDto {
  id: string;
  slug: string;
  name: LocalizedTextDto;
  category: {
    id: string;
    slug: string;
    name: LocalizedTextDto;
  };
  venue: {
    name: LocalizedTextDto;
    city: CityDto;
  };
  banner_url: string;
  status: EventStatus;
  is_sale_paused: boolean;
  is_featured: boolean;
  /** Lowest listed ticket price, VND integer. */
  min_price: number;
  availability: EventAvailability;
  /** Nearest session that has not started yet (UTC ISO 8601); null when none is left. */
  next_session: {
    id: string;
    starts_at: string;
  } | null;
  /** Sessions that have not started yet, including `next_session`. */
  upcoming_session_count: number;
}

/** Localized text of the public catalog APIs, where either language may be missing. */
export interface PublicLocalizedTextDto {
  vi: string | null;
  en: string | null;
}

/** Payload of one entry of `GET /api/v1/events` (catalog `PublicEventSummaryResponse`). */
export interface PublicEventSummaryDto {
  id: string;
  slug: string;
  name: PublicLocalizedTextDto;
  category: { id: string; slug: string; name: PublicLocalizedTextDto } | null;
  venue: { name: PublicLocalizedTextDto; city: { code: string; name: PublicLocalizedTextDto } };
  bannerUrl: string | null;
  status: "PUBLISHED";
  salePaused: boolean;
  featured: boolean;
  minPrice: number | null;
  maxPrice: number | null;
  currency: "VND";
  nextSessionStartsAt: string | null;
  upcomingSessionCount: number;
}

/** Payload of `GET /api/v1/events`: zero-based page. */
export interface PublicEventPageDto {
  content: PublicEventSummaryDto[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/** Payload of one entry of `GET /api/v1/events/suggestions`. */
export interface PublicEventSuggestionDto {
  id: string;
  slug: string;
  name: PublicLocalizedTextDto;
}

/** What the buyer can do with an event right now, in display priority order. */
export type EventSaleState = "ON_SALE" | "SOLD_OUT" | "SALE_PAUSED" | "CANCELLED";

export interface Category {
  id: string;
  slug: string;
  name: string;
}

export interface City {
  code: string;
  name: string;
}

/** Event list item localized for the current UI language. */
export interface EventSummary {
  id: string;
  slug: string;
  name: string;
  categoryName: string;
  venueName: string;
  cityName: string;
  bannerUrl: string;
  /** Null when the event has no ticket price yet: no price is shown. */
  minPrice: number | null;
  saleState: EventSaleState;
  nextSessionStartsAt: string | null;
  /** Upcoming sessions besides the nearest one, shown as "+N". */
  extraSessionCount: number;
}

/**
 * Gateway payload for one keyword suggestion: a published event whose name matches
 * what the buyer is typing. Assumed endpoint, not yet described in the architecture docs.
 */
export interface EventSuggestionDto {
  id: string;
  name: LocalizedTextDto;
}

/** Keyword suggestion localized for the current UI language. */
export interface KeywordSuggestion {
  id: string;
  text: string;
}
