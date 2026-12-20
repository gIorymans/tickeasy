import { WAITING_ROOM_PRE_QUEUE_MS } from "@/config/api";
import type { EventDetail, EventSession, TicketClass } from "@/types/event-detail";

// Time-dependent rules of the event detail page. They take `now` explicitly so the server
// computes them once per request and the client renders the same result after hydration.

/** What the buyer sees for one session, most final state first. */
export type SessionSaleState = "CANCELLED" | "SALE_PAUSED" | "SOLD_OUT" | "LOW_STOCK" | "AVAILABLE" | "UNKNOWN";

export interface SessionOption {
  id: string;
  startsAt: string;
  endsAt: string;
  state: SessionSaleState;
  /** Only sessions with tickets left can be picked; the others stay listed with their reason. */
  isSelectable: boolean;
}

/** Why "Chọn vé" is unavailable for the whole event, in priority order. */
export type PurchaseBlock =
  | { reason: "CANCELLED" }
  | { reason: "ENDED" }
  | { reason: "SALE_PAUSED" }
  | { reason: "NOT_OPEN"; opensAt: string }
  | { reason: "SALE_CLOSED" }
  | { reason: "SOLD_OUT" }
  | { reason: "NO_SESSION" };

/** Ticket class with the price that applies right now. */
export interface TicketClassOffer {
  ticketClass: TicketClass;
  /** Price charged at checkout before any voucher, VND integer. */
  currentPrice: number;
  /** Early-bird conditions while the early-bird price applies, otherwise null. */
  activeEarlyBird: TicketClass["earlyBird"];
}

function toSessionState(event: EventDetail, session: EventSession): SessionSaleState {
  if (event.status === "CANCELLED" || session.status === "CANCELLED") return "CANCELLED";
  if (event.isSalePaused) return "SALE_PAUSED";
  return session.availability;
}

/**
 * Sessions that have not started yet, in chronological order. Sold out and cancelled
 * sessions are kept so the buyer can see why they cannot be chosen.
 */
export function listUpcomingSessions(event: EventDetail, now: number): SessionOption[] {
  return event.sessions
    .filter((session) => session.status !== "COMPLETED" && Date.parse(session.startsAt) > now)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
    .map((session) => {
      const state = toSessionState(event, session);
      return {
        id: session.id,
        startsAt: session.startsAt,
        endsAt: session.endsAt,
        state,
        isSelectable: state === "AVAILABLE" || state === "LOW_STOCK" || state === "UNKNOWN",
      };
    });
}

/**
 * When an event with its own waiting room starts taking buyers into the pre-sale draw
 * (booking-reservation-business.md 4.2).
 * @param saleStartAt UTC ISO 8601 sale start
 * @returns UTC ISO 8601
 */
export function preQueueOpensAt(saleStartAt: string): string {
  return new Date(Date.parse(saleStartAt) - WAITING_ROOM_PRE_QUEUE_MS).toISOString();
}

/**
 * Event-wide reason that prevents booking, or null when the buyer only has to pick a session.
 * Before the sale start an event with its own waiting room is open from `preQueueOpensAt`, since
 * "Chọn vé" then leads into the pre-sale draw.
 * @param sessions output of `listUpcomingSessions`
 */
export function resolvePurchaseBlock(
  event: EventDetail,
  sessions: SessionOption[],
  now: number,
): PurchaseBlock | null {
  if (event.status === "CANCELLED") return { reason: "CANCELLED" };
  if (event.status === "COMPLETED" || sessions.length === 0) return { reason: "ENDED" };
  if (event.isSalePaused) return { reason: "SALE_PAUSED" };
  const opensAt = event.isWaitingRoomEnabled ? preQueueOpensAt(event.saleStartAt) : event.saleStartAt;
  if (now < Date.parse(opensAt)) return { reason: "NOT_OPEN", opensAt: event.saleStartAt };
  if (now > Date.parse(event.saleEndAt)) return { reason: "SALE_CLOSED" };
  if (sessions.some((session) => session.isSelectable)) return null;
  const isAllSoldOut = sessions.every(
    (session) => session.state === "SOLD_OUT" || session.state === "CANCELLED",
  ) && sessions.some((session) => session.state === "SOLD_OUT");
  return { reason: isAllSoldOut ? "SOLD_OUT" : "NO_SESSION" };
}

function isEarlyBirdActive(earlyBird: NonNullable<TicketClass["earlyBird"]>, now: number): boolean {
  if (earlyBird.endsAt !== null && now >= Date.parse(earlyBird.endsAt)) return false;
  if (earlyBird.remainingQuantity !== null && earlyBird.remainingQuantity <= 0) return false;
  return true;
}

/** Applies the early-bird price while it lasts (discount-promotion-business 1.1). */
export function resolveTicketClassOffers(classes: TicketClass[], now: number): TicketClassOffer[] {
  return classes.map((ticketClass) => {
    const earlyBird = ticketClass.earlyBird;
    const isActive = earlyBird !== null && isEarlyBirdActive(earlyBird, now);
    return {
      ticketClass,
      currentPrice: isActive ? earlyBird.price : ticketClass.listPrice,
      activeEarlyBird: isActive ? earlyBird : null,
    };
  });
}

/**
 * Lowest price the buyer can pay right now, so "Từ ... ₫" matches the checkout total
 * when no voucher is applied (DESIGN.md Do's). Falls back to the catalog `minPrice`.
 */
export function lowestCurrentPrice(offers: TicketClassOffer[], fallback: number): number {
  if (offers.length === 0) return fallback;
  return Math.min(...offers.map((offer) => offer.currentPrice));
}

/**
 * Picks the session to show as selected: the requested one when it can still be booked,
 * otherwise the only session when there is exactly one bookable choice.
 */
function resolveInitialSessionId(sessions: SessionOption[], requested: string | null): string | null {
  const selectable = sessions.filter((session) => session.isSelectable);
  if (requested && selectable.some((session) => session.id === requested)) return requested;
  return sessions.length === 1 && selectable.length === 1 ? (selectable[0]?.id ?? null) : null;
}

export interface EventDetailState {
  sessions: SessionOption[];
  purchaseBlock: PurchaseBlock | null;
  offers: TicketClassOffer[];
  fromPrice: number;
  initialSessionId: string | null;
}

/**
 * Everything on the page that depends on the current time, resolved in one place.
 * @param requestedSessionId `?session=` from the URL, if any
 * @param now reference instant in epoch milliseconds
 */
export function resolveEventDetailState(
  event: EventDetail,
  requestedSessionId: string | null,
  now: number = Date.now(),
): EventDetailState {
  const sessions = listUpcomingSessions(event, now);
  const offers = resolveTicketClassOffers(event.ticketClasses, now);
  return {
    sessions,
    purchaseBlock: resolvePurchaseBlock(event, sessions, now),
    offers,
    fromPrice: lowestCurrentPrice(offers, event.minPrice),
    initialSessionId: resolveInitialSessionId(sessions, requestedSessionId),
  };
}
