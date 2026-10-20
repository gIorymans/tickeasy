import { API_PATHS, IS_MOCK_API } from "@/config/api";
import type { AppLocale } from "@/i18n/routing";
import { isApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import { mockGetEventDetail } from "@/mocks/event-detail.mock";
import { withMockLatency } from "@/mocks/mock-utils";
import type {
  EventDetail,
  EventDetailDto,
  EventSession,
  EventSessionDto,
  RefundPolicy,
  TicketClass,
  TicketClassDto,
} from "@/types/event-detail";

/** Event statuses a buyer may open; drafts and rejected events stay private. */
const PUBLIC_STATUSES: ReadonlySet<EventDetailDto["status"]> = new Set([
  "PUBLISHED",
  "COMPLETED",
  "CANCELLED",
]);

/** Organizer refund template, tiers sorted from the earliest deadline (shared with booking step 2). */
export function toRefundPolicy(dto: EventDetailDto["refund_policy"]): RefundPolicy {
  if (dto.type === "NO_REFUND") return { type: "NO_REFUND" };
  return {
    type: "TIME_BASED",
    tiers: dto.tiers
      .map((tier) => ({ minDaysBefore: tier.min_days_before, refundPercent: tier.refund_percent }))
      .sort((a, b) => b.minDaysBefore - a.minDaysBefore),
  };
}

/**
 * Localized ticket class, shared by the event page and booking step 1 so both show the same
 * names, zones and prices.
 */
export function toTicketClass(item: TicketClassDto, locale: AppLocale): TicketClass {
  return {
    id: item.id,
    name: item.name[locale],
    zoneNames: item.zones.map((zone) => zone.name),
    zoneIds: item.zones.map((zone) => zone.id),
    seatType: item.seat_type,
    maxPerOrder: item.max_per_order,
    saleStartAt: item.sale_start_at,
    saleEndAt: item.sale_end_at,
    listPrice: item.price,
    earlyBird: item.early_bird && {
      price: item.early_bird.price,
      endsAt: item.early_bird.ends_at,
      remainingQuantity: item.early_bird.remaining_quantity,
    },
    groupDiscount: item.group_discount && {
      minQuantity: item.group_discount.min_quantity,
      type: item.group_discount.discount_type,
      value: item.group_discount.discount_value,
    },
  };
}

export function toEventSession(session: EventSessionDto): EventSession {
  return {
    id: session.id,
    startsAt: session.starts_at,
    endsAt: session.ends_at,
    status: session.status,
    availability: session.availability,
  };
}

function toEventDetail(dto: EventDetailDto, locale: AppLocale): EventDetail {
  const [longitude, latitude] = dto.venue.location.coordinates;
  return {
    id: dto.id,
    slug: dto.slug,
    name: dto.name[locale],
    categoryName: dto.category.name[locale],
    venue: {
      name: dto.venue.name[locale],
      cityName: dto.venue.city.name[locale],
      address: dto.venue.address[locale],
      latitude,
      longitude,
    },
    descriptionHtml: dto.description[locale],
    bannerUrl: dto.banner_url,
    saleStartAt: dto.sale_start_at,
    saleEndAt: dto.sale_end_at,
    status: dto.status,
    isSalePaused: dto.is_sale_paused,
    minPrice: dto.min_price,
    maxPrice: dto.max_price,
    rules: dto.rules[locale],
    refundPolicy: toRefundPolicy(dto.refund_policy),
    faqs: dto.faqs.map((faq) => ({ question: faq.question[locale], answer: faq.answer[locale] })),
    ticketClasses: dto.ticket_classes.map((item) => toTicketClass(item, locale)),
    sessions: dto.sessions.map(toEventSession),
    organizer: {
      name: dto.organizer.display_name,
      logoUrl: dto.organizer.logo_url,
      description: dto.organizer.description,
    },
    maxTicketsPerAccount: dto.max_tickets_per_account,
    isWaitingRoomEnabled: dto.is_waiting_room_enabled,
    cancellationNotice: dto.cancellation?.announcement_text ?? null,
  };
}

/**
 * Public detail of one event (FR21). Assumed gateway contract: `GET /api/v1/events/{slug}`,
 * not yet described in the architecture docs.
 * @param params.slug `events.slug` from the URL
 * @returns the localized event, or null when it does not exist or is not public
 * @throws ApiError for any failure other than "not found"
 */
export async function fetchEventDetail(params: {
  locale: AppLocale;
  slug: string;
}): Promise<EventDetail | null> {
  const { locale, slug } = params;
  try {
    const response = IS_MOCK_API
      ? await withMockLatency(() => mockGetEventDetail(slug))
      : await apiRequest<EventDetailDto>(`${API_PATHS.events}/${encodeURIComponent(slug)}`);
    if (!PUBLIC_STATUSES.has(response.data.status)) return null;
    return toEventDetail(response.data, locale);
  } catch (error) {
    if (isApiError(error) && error.status === 404) return null;
    throw error;
  }
}
