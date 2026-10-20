import { resolveTicketClassOffers, type TicketClassOffer } from "@/lib/events/event-detail-state";
import type { Seat, SessionBooking } from "@/types/booking";
import type { TicketClass } from "@/types/event-detail";

// Rules of booking step 1 (booking-reservation-business 2.1), kept free of React so they can be
// reused by every part of the screen. They take `now` explicitly, like the event detail rules.

/** Whether a ticket class can be bought in this session right now. */
export type TicketClassSaleState = "ON_SALE" | "SOLD_OUT" | "NOT_OPEN" | "SALE_ENDED";

/** Which limit stops the buyer from adding another ticket of a class. */
export type QuantityLimit = "REMAINING" | "MAX_PER_ORDER" | "ACCOUNT";

/** Seat the buyer picked; kept with enough data to show it without reloading its zone. */
export interface SelectedSeat {
  id: string;
  label: string;
  row: string;
  zoneId: string;
  ticketClassId: string;
}

export interface TicketSelection {
  seats: SelectedSeat[];
  /** GA quantity by ticket class id. */
  quantities: Record<string, number>;
}

export const EMPTY_SELECTION: TicketSelection = { seats: [], quantities: {} };

export interface BookingClassOption {
  offer: TicketClassOffer;
  saleState: TicketClassSaleState;
  remaining: number;
  /** Tickets of this class in the selection (GA quantity or picked seats). */
  selectedCount: number;
  /** Limit reached by `selectedCount`, or null while one more ticket can be added. */
  limit: QuantityLimit | null;
  /** Most tickets of this class the order may hold with the rest of the selection unchanged. */
  maxCount: number;
}

export interface SummaryLine {
  key: string;
  ticketClassId: string;
  className: string;
  /** Seat label for numbered seats; null for GA lines. */
  seatLabel: string | null;
  quantity: number;
  unitPrice: number;
  amount: number;
}

/** Why the selection cannot be held yet, in the order the buyer should fix it. */
export type SelectionIssue =
  | { kind: "EMPTY" }
  | { kind: "CLASS_CLOSED"; className: string }
  | { kind: "OVER_REMAINING"; className: string; remaining: number }
  | { kind: "OVER_ACCOUNT"; allowed: number; excess: number }
  | { kind: "ORPHAN"; labels: string[] };

export interface SelectionSummary {
  options: BookingClassOption[];
  lines: SummaryLine[];
  totalCount: number;
  /** Display-only subtotal; the payable total comes from the gateway in step 2 (TASKS 08). */
  subtotal: number;
  /** Tickets this account may still buy for the event (per-account limit minus tickets bought). */
  accountAllowance: number;
  issue: SelectionIssue | null;
}

/**
 * Sale state of a class in this session: its own sale window first, then the inventory.
 * @param remaining tickets left in this session
 */
export function resolveClassSaleState(ticketClass: TicketClass, remaining: number, now: number): TicketClassSaleState {
  if (now < Date.parse(ticketClass.saleStartAt)) return "NOT_OPEN";
  if (now > Date.parse(ticketClass.saleEndAt)) return "SALE_ENDED";
  if (remaining <= 0) return "SOLD_OUT";
  return "ON_SALE";
}

function countByClass(selection: TicketSelection): Map<string, number> {
  const counts = new Map<string, number>(Object.entries(selection.quantities));
  for (const seat of selection.seats) {
    counts.set(seat.ticketClassId, (counts.get(seat.ticketClassId) ?? 0) + 1);
  }
  return counts;
}

/** Tickets the account may still buy for the event (business rule 2.1, 2 to 4 per account). */
export function accountAllowance(booking: SessionBooking): number {
  return Math.max(0, booking.event.maxTicketsPerAccount - booking.purchasedTicketCount);
}

/**
 * Prices, states and limits of every class plus the order lines and the first blocking issue.
 * @param orphans empty seats the selection would leave alone (see `findOrphanSeats`)
 */
export function summarizeSelection(
  booking: SessionBooking,
  selection: TicketSelection,
  orphans: readonly Seat[],
  now: number,
): SelectionSummary {
  const counts = countByClass(selection);
  const totalCount = [...counts.values()].reduce((sum, count) => sum + count, 0);
  const allowance = accountAllowance(booking);

  const options = resolveTicketClassOffers(booking.ticketClasses, now).map((offer): BookingClassOption => {
    const { ticketClass } = offer;
    const remaining = booking.remainingByClass[ticketClass.id] ?? 0;
    const saleState = resolveClassSaleState(ticketClass, remaining, now);
    const selectedCount = counts.get(ticketClass.id) ?? 0;
    const accountRoom = allowance - (totalCount - selectedCount);
    const caps: [QuantityLimit, number][] = [
      ["REMAINING", remaining],
      ["MAX_PER_ORDER", ticketClass.maxPerOrder],
      ["ACCOUNT", accountRoom],
    ];
    // The tightest cap explains the lock; on a tie the class's own limits read more precisely.
    const [binding, maxCount] = caps.reduce((tightest, cap) => (cap[1] < tightest[1] ? cap : tightest));
    return {
      offer,
      saleState,
      remaining,
      selectedCount,
      limit: selectedCount >= maxCount ? binding : null,
      maxCount: Math.max(0, maxCount),
    };
  });

  const optionById = new Map(options.map((option) => [option.offer.ticketClass.id, option]));
  const lines: SummaryLine[] = [];
  for (const option of options) {
    const { ticketClass, currentPrice } = option.offer;
    const quantity = selection.quantities[ticketClass.id] ?? 0;
    if (quantity > 0) {
      lines.push({
        key: ticketClass.id,
        ticketClassId: ticketClass.id,
        className: ticketClass.name,
        seatLabel: null,
        quantity,
        unitPrice: currentPrice,
        amount: currentPrice * quantity,
      });
    }
  }
  for (const seat of selection.seats) {
    const option = optionById.get(seat.ticketClassId);
    if (!option) continue;
    const { ticketClass, currentPrice } = option.offer;
    lines.push({
      key: seat.id,
      ticketClassId: ticketClass.id,
      className: ticketClass.name,
      seatLabel: seat.label,
      quantity: 1,
      unitPrice: currentPrice,
      amount: currentPrice,
    });
  }

  return {
    options,
    lines,
    totalCount,
    subtotal: lines.reduce((sum, line) => sum + line.amount, 0),
    accountAllowance: allowance,
    issue: findIssue(options, totalCount, allowance, orphans),
  };
}

function findIssue(
  options: BookingClassOption[],
  totalCount: number,
  allowance: number,
  orphans: readonly Seat[],
): SelectionIssue | null {
  if (totalCount === 0) return { kind: "EMPTY" };
  for (const option of options) {
    if (option.selectedCount === 0) continue;
    const className = option.offer.ticketClass.name;
    if (option.saleState !== "ON_SALE") return { kind: "CLASS_CLOSED", className };
    if (option.selectedCount > option.remaining) {
      return { kind: "OVER_REMAINING", className, remaining: option.remaining };
    }
  }
  if (totalCount > allowance) return { kind: "OVER_ACCOUNT", allowed: allowance, excess: totalCount - allowance };
  if (orphans.length > 0) return { kind: "ORPHAN", labels: orphans.map((seat) => seat.label) };
  return null;
}
