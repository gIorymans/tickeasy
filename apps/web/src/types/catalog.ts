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
  minPrice: number;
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
