import { pickLocalized } from "@/lib/i18n/localized-text";
import { API_PATHS } from "@/config/api";
import type { AppLocale } from "@/i18n/routing";
import { isApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import { toLocalizedText } from "./catalog-service";
import type {
  EventDetail,
  EventDetailDto,
  EventSession,
  EventSessionDto,
  PublicEventDetailDto,
  RefundPolicy,
  TicketClass,
  TicketClassDto,
} from "@/types/event-detail";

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

const toDays = (hours: number) => hours / 24;

/** Price tier in effect now, the lowest when several overlap; a quantity tier has no dates. */
function toEarlyBird(tiers: PublicEventDetailDto["ticketTypes"][number]["priceTiers"], now: number): TicketClass["earlyBird"] {
  const active = tiers.filter((tier) => (!tier.startsAt || Date.parse(tier.startsAt) <= now) && (!tier.endsAt || now < Date.parse(tier.endsAt)));
  const best = active.reduce<(typeof active)[number] | null>((lowest, tier) => (!lowest || tier.price < lowest.price ? tier : lowest), null);
  // What is left of a quantity tier lives in booking inventory, which is not part of this API.
  return best && { price: best.price, endsAt: best.endsAt, remainingQuantity: null };
}

/** Session availability stays unknown: the catalog does not own inventory, booking decides. */
function toPublicEventDetail(dto: PublicEventDetailDto, locale: AppLocale, now: number): EventDetail {
  const text = (value: PublicEventDetailDto["name"] | null) => toLocalizedText(value, locale);
  const shown = pickLocalized(dto.description ?? dto.name, locale);
  const [longitude, latitude] = dto.venue.location.coordinates;
  return {
    id: dto.id,
    slug: dto.slug,
    name: text(dto.name),
    categoryName: text(dto.category?.name ?? null),
    venue: { name: text(dto.venue.name), cityName: text(dto.venue.city.name), address: text(dto.venue.address), latitude, longitude },
    descriptionHtml: text(dto.description),
    untranslatedLang: shown.isFallback ? shown.lang : null,
    bannerUrl: dto.bannerUrl ?? "",
    // An empty bound parses to NaN, so it never closes the sale.
    saleStartAt: dto.saleStartAt ?? "",
    saleEndAt: dto.saleEndAt ?? "",
    status: dto.status,
    isSalePaused: dto.salePaused,
    minPrice: dto.minPrice ?? 0,
    maxPrice: dto.maxPrice ?? 0,
    rules: text(dto.rules),
    refundPolicy: dto.refundPolicy?.type === "TIERED"
      ? {
          type: "TIME_BASED",
          tiers: dto.refundPolicy.tiers
            .map((tier) => ({ minDaysBefore: toDays(tier.minHoursBeforeSession), refundPercent: tier.refundRateBp / 100 }))
            .sort((a, b) => b.minDaysBefore - a.minDaysBefore),
        }
      : { type: "NO_REFUND" },
    faqs: dto.faqs.map((faq) => ({ question: text(faq.question), answer: text(faq.answer) })),
    ticketClasses: dto.ticketTypes.map((item) => ({
      id: item.id,
      name: text(item.name),
      zoneNames: item.zones.map((zone) => zone.name ?? zone.id),
      zoneIds: item.zones.map((zone) => zone.id),
      seatType: item.seatType,
      maxPerOrder: item.maxPerOrder,
      saleStartAt: item.saleStartAt,
      saleEndAt: item.saleEndAt,
      listPrice: item.price,
      earlyBird: toEarlyBird(item.priceTiers, now),
      groupDiscount: item.groupDiscount && {
        minQuantity: item.groupDiscount.minQuantity,
        type: item.groupDiscount.discountType,
        value: item.groupDiscount.discountType === "PERCENTAGE" ? (item.groupDiscount.discountRateBp ?? 0) / 100 : (item.groupDiscount.discountAmount ?? 0),
      },
    })),
    sessions: dto.sessions.map((session) => ({ id: session.id, startsAt: session.startsAt, endsAt: session.endsAt, status: session.status, availability: "UNKNOWN" })),
    organizer: null,
    maxTicketsPerAccount: dto.salesPolicy.maxTicketsPerAccount,
    isWaitingRoomEnabled: dto.salesPolicy.waitingRoomEnabled,
    cancellationNotice: dto.cancellation?.announcementText ?? null,
  };
}

/**
 * Public detail of one event (FR21).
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
    const response = await apiRequest<PublicEventDetailDto>(`${API_PATHS.events}/${encodeURIComponent(slug)}`);
    return toPublicEventDetail(response.data, locale, Date.now());
  } catch (error) {
    // A malformed slug can never name an event: same page as an unknown one.
    if (isApiError(error) && (error.status === 404 || error.code === "CATALOG_EVENT_SLUG_INVALID")) return null;
    throw error;
  }
}
