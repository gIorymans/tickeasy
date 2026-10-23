import { FeaturedEventError } from "@/lib/admin/featured-events";
import { matchesSearchTerm } from "@/lib/admin/search-match";
import type { ApiResponse } from "@/lib/api/types";
import type { FeaturedEventDto, FeaturedEventState } from "@/types/admin";
import type { EventSummaryDto } from "@/types/catalog";
import { listMockEventSummaries } from "./catalog.mock";
import { mockCompletedEventSummary, mockEventOrganizerName } from "./event-detail.mock";
import { withMockLatency } from "./mock-utils";
import { assertMockSession } from "./session.mock";

const SEARCH_LIMIT = 20;

/** Catalog events plus one that has ended, which the buyer list no longer returns. */
const COMPLETED_EVENT = mockCompletedEventSummary();
const allEvents = (): EventSummaryDto[] => [...listMockEventSummaries(), COMPLETED_EVENT];

/**
 * Pinned event ids in display order. Starts from the catalog's featured events plus three pinned
 * before they went wrong (sold out, cancelled, ended), so every warning can be checked.
 */
const featuredIds: string[] = [
  ...listMockEventSummaries()
    .filter((event) => event.is_featured)
    .map((event) => event.id),
  "6711b2e0d3c2b4e5f6070004",
  "6711b2e0d3c2b4e5f6070006",
  COMPLETED_EVENT.id,
];

/** Keeps the catalog `is_featured` flag in step with the pinned list read by buyer pages. */
function syncFeaturedFlags(): void {
  allEvents().forEach((event) => {
    event.is_featured = featuredIds.includes(event.id);
  });
}
syncFeaturedFlags();

/**
 * Cancelled outranks ended, then paused, then sold out, like the buyer pages. `next_session` is
 * the nearest session not started yet, so an event without one has ended.
 */
function stateOf(event: EventSummaryDto): FeaturedEventState {
  if (event.status === "CANCELLED") return "CANCELLED";
  if (event.status === "COMPLETED" || !event.next_session) return "ENDED";
  if (event.is_sale_paused) return "SALE_PAUSED";
  if (event.availability === "SOLD_OUT") return "SOLD_OUT";
  return "ON_SALE";
}

function toDto(event: EventSummaryDto): FeaturedEventDto {
  return {
    id: event.id,
    slug: event.slug,
    name: { ...event.name },
    banner_url: event.banner_url || null,
    organizer_name: mockEventOrganizerName(event.slug),
    next_session_at: event.next_session?.starts_at ?? null,
    state: stateOf(event),
    is_featured: featuredIds.includes(event.id),
  };
}

function find(id: string): EventSummaryDto | undefined {
  return allEvents().find((event) => event.id === id);
}

function pinned(): FeaturedEventDto[] {
  return featuredIds.flatMap((id) => {
    const event = find(id);
    return event ? [toDto(event)] : [];
  });
}

/** Mock of `GET /api/v1/admin/featured-events`, in display order (TASK 16.1). */
export function mockListFeaturedEvents(signal?: AbortSignal): Promise<ApiResponse<FeaturedEventDto[]>> {
  assertMockSession();
  return withMockLatency(() => ({ data: pinned(), meta: {} }), signal);
}

/**
 * Mock of `GET /api/v1/admin/events?status=APPROVED&q=`: approved events whose name (either
 * language) or code contains the term (TASK 16.2). Only events on sale or sold out can be pinned:
 * events with paused sales are left out, while cancelled and ended ones are returned so the admin
 * sees why they cannot be pinned.
 */
export function mockSearchFeaturableEvents(term: string, signal?: AbortSignal): Promise<ApiResponse<FeaturedEventDto[]>> {
  assertMockSession();
  const keyword = term.trim();
  return withMockLatency(() => {
    const matches = allEvents().filter(
      (event) =>
        stateOf(event) !== "SALE_PAUSED" &&
        (!keyword ||
          event.id.toLowerCase().includes(keyword.toLowerCase()) ||
          matchesSearchTerm(event.name.vi, keyword) ||
          matchesSearchTerm(event.name.en, keyword)),
    );
    return { data: matches.slice(0, SEARCH_LIMIT).map(toDto), meta: {} };
  }, signal, 250);
}

/** Mock of `POST /api/v1/admin/featured-events`: the event goes last in the list. */
export function mockAddFeaturedEvent(id: string): Promise<ApiResponse<FeaturedEventDto[]>> {
  assertMockSession();
  return withMockLatency(() => {
    const event = find(id);
    if (!event) throw new FeaturedEventError("notFound");
    if (featuredIds.includes(id)) throw new FeaturedEventError("alreadyFeatured");
    const state = stateOf(event);
    if (state === "CANCELLED") throw new FeaturedEventError("cancelled");
    if (state === "ENDED") throw new FeaturedEventError("ended");
    if (state === "SALE_PAUSED") throw new FeaturedEventError("salePaused");
    featuredIds.push(id);
    syncFeaturedFlags();
    return { data: pinned(), meta: {} };
  }, undefined, 400);
}

/** Mock of `DELETE /api/v1/admin/featured-events/{id}`. */
export function mockRemoveFeaturedEvent(id: string): Promise<ApiResponse<FeaturedEventDto[]>> {
  assertMockSession();
  return withMockLatency(() => {
    const index = featuredIds.indexOf(id);
    if (index !== -1) featuredIds.splice(index, 1);
    syncFeaturedFlags();
    return { data: pinned(), meta: {} };
  }, undefined, 400);
}

/**
 * Mock of `PUT /api/v1/admin/featured-events/order`.
 * @param orderedIds every pinned event id in the new display order
 */
export function mockReorderFeaturedEvents(orderedIds: string[]): Promise<ApiResponse<FeaturedEventDto[]>> {
  assertMockSession();
  return withMockLatency(() => {
    const sameSet = orderedIds.length === featuredIds.length && orderedIds.every((id) => featuredIds.includes(id));
    if (!sameSet) throw new Error("Danh sách thứ tự không khớp với sự kiện đang ghim. Tải lại trang rồi thử lại.");
    featuredIds.splice(0, featuredIds.length, ...orderedIds);
    return { data: pinned(), meta: {} };
  }, undefined, 300);
}
