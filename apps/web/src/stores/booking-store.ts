import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { EMPTY_SELECTION, type SelectedSeat, type TicketSelection } from "@/lib/booking/ticket-selection";
import type { Reservation, Seat } from "@/types/booking";

// The single store of the booking flow (techstack.md). It is kept per tab in sessionStorage so a
// reload keeps the selection and the hold, while another tab starts its own flow; the gateway
// still owns the hold and is asked again after a reload.

const STORAGE_KEY = "tickeasy.booking";

/** Storage used while rendering on the server, where sessionStorage does not exist. */
const NO_STORAGE: StateStorage = {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
};

interface BookingDraft extends TicketSelection {
  sessionId: string;
}

/**
 * Idempotency key of the step 3 "create order" request. The same request (same hold, method,
 * total and voucher) always carries the same key, across double clicks, retries and reloads, so the
 * gateway never opens two payment transactions for it. A different request gets a new key, because
 * a key reused with another body is refused.
 */
export interface PaymentAttempt {
  reservationId: string;
  /** Request content the key belongs to, from `paymentFingerprint`. */
  fingerprint: string;
  idempotencyKey: string;
}

/**
 * Step 3 state that replaces the payment page content and takes the hold timer down: the browser
 * is being sent to the provider page, or the gateway ended the hold while creating the order.
 * Cleared when the payment page is left.
 */
export type PaymentStage = { kind: "handoff"; payUrl: string } | { kind: "holdEnded" } | { kind: "eventCancelled" };

interface BookingState {
  /** Selection being built in step 1; one session at a time. */
  draft: BookingDraft | null;
  /** Hold created by this tab, shown by the countdown on steps 1 to 3. */
  reservation: Reservation | null;
  setQuantity: (sessionId: string, ticketClassId: string, quantity: number) => void;
  toggleSeat: (sessionId: string, seat: SelectedSeat) => void;
  removeSeats: (sessionId: string, seatIds: readonly string[]) => void;
  /** Drops every ticket of a class, e.g. when it sold out while the buyer was choosing. */
  removeClass: (sessionId: string, ticketClassId: string) => void;
  /**
   * Forgets the whole selection of a session: after "Hủy giữ chỗ" the buyer starts over, so the
   * seats just given back must not stay picked and add up with the next choice.
   */
  clearDraft: (sessionId: string) => void;
  setReservation: (reservation: Reservation | null) => void;
  /**
   * Labels of picked seats another buyer took meanwhile, removed from the selection by the last
   * seat refresh. Not persisted: the notice belongs to the page that saw it happen.
   */
  takenSeatLabels: string[];
  /**
   * Drops picked seats that a seat refresh reports as taken. Skipped while this tab holds the
   * session, because the hold itself makes the buyer's seats unavailable to others.
   * @param seats fresh seats of one zone
   */
  dropTakenSeats: (sessionId: string, seats: readonly Seat[]) => void;
  clearTakenSeats: () => void;
  paymentAttempt: PaymentAttempt | null;
  /**
   * Returns the idempotency key of this request, creating and storing one when the request
   * differs from the last one.
   */
  claimIdempotencyKey: (reservationId: string, fingerprint: string) => string;
  /** Not persisted: after a reload the page offers the payment button again (same key). */
  paymentStage: PaymentStage | null;
  setPaymentStage: (stage: PaymentStage | null) => void;
  /**
   * Payment result (TASK 10): forgets what the finished attempt left in this tab. The idempotency
   * key always goes, so paying again opens a new transaction. The hold of the session becomes
   * `hold`, the one the gateway still keeps (null once released or sold); the selection is kept
   * only when the buyer may choose the same tickets again.
   */
  settlePayment: (sessionId: string, settlement: { hold: Reservation | null; keepSelection: boolean }) => void;
}

function draftOf(state: BookingState, sessionId: string): BookingDraft {
  return state.draft?.sessionId === sessionId ? state.draft : { sessionId, seats: [], quantities: {} };
}

export const useBookingStore = create<BookingState>()(
  persist(
    (set, get) => ({
      draft: null,
      reservation: null,
      setQuantity: (sessionId, ticketClassId, quantity) =>
        set((state) => {
          const draft = draftOf(state, sessionId);
          const quantities = { ...draft.quantities };
          if (quantity > 0) quantities[ticketClassId] = quantity;
          else delete quantities[ticketClassId];
          return { draft: { ...draft, quantities } };
        }),
      toggleSeat: (sessionId, seat) =>
        set((state) => {
          const draft = draftOf(state, sessionId);
          const isPicked = draft.seats.some((item) => item.id === seat.id);
          const seats = isPicked ? draft.seats.filter((item) => item.id !== seat.id) : [...draft.seats, seat];
          return { draft: { ...draft, seats } };
        }),
      removeSeats: (sessionId, seatIds) =>
        set((state) => {
          const draft = draftOf(state, sessionId);
          const removed = new Set(seatIds);
          return { draft: { ...draft, seats: draft.seats.filter((item) => !removed.has(item.id)) } };
        }),
      removeClass: (sessionId, ticketClassId) =>
        set((state) => {
          const draft = draftOf(state, sessionId);
          const quantities = { ...draft.quantities };
          delete quantities[ticketClassId];
          return {
            draft: { ...draft, quantities, seats: draft.seats.filter((item) => item.ticketClassId !== ticketClassId) },
          };
        }),
      clearDraft: (sessionId) =>
        set((state) => (state.draft?.sessionId === sessionId ? { draft: null, takenSeatLabels: [] } : {})),
      setReservation: (reservation) => set({ reservation }),
      takenSeatLabels: [],
      dropTakenSeats: (sessionId, seats) =>
        set((state) => {
          if (state.reservation?.sessionId === sessionId || state.draft?.sessionId !== sessionId) return {};
          const unavailable = new Set(seats.filter((seat) => !seat.isAvailable).map((seat) => seat.id));
          const taken = state.draft.seats.filter((seat) => unavailable.has(seat.id));
          if (taken.length === 0) return {};
          return {
            draft: { ...state.draft, seats: state.draft.seats.filter((seat) => !unavailable.has(seat.id)) },
            takenSeatLabels: taken.map((seat) => seat.label),
          };
        }),
      clearTakenSeats: () => set({ takenSeatLabels: [] }),
      paymentAttempt: null,
      claimIdempotencyKey: (reservationId, fingerprint) => {
        const current = get().paymentAttempt;
        if (current?.reservationId === reservationId && current.fingerprint === fingerprint) {
          return current.idempotencyKey;
        }
        const idempotencyKey = crypto.randomUUID();
        set({ paymentAttempt: { reservationId, fingerprint, idempotencyKey } });
        return idempotencyKey;
      },
      paymentStage: null,
      setPaymentStage: (paymentStage) => set({ paymentStage }),
      settlePayment: (sessionId, { hold, keepSelection }) =>
        set((state) => ({
          paymentAttempt: null,
          reservation: hold ?? (state.reservation?.sessionId === sessionId ? null : state.reservation),
          draft: keepSelection || state.draft?.sessionId !== sessionId ? state.draft : null,
        })),
    }),
    {
      name: STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => (typeof window === "undefined" ? NO_STORAGE : window.sessionStorage)),
      partialize: (state) => ({
        draft: state.draft,
        reservation: state.reservation,
        paymentAttempt: state.paymentAttempt,
      }),
      // Read after mount (useBookingStoreHydrated) so the first client render matches the server.
      skipHydration: true,
    },
  ),
);

/** Selection of one session; empty when the stored draft belongs to another session. */
export function selectDraft(sessionId: string) {
  return (state: BookingState): TicketSelection =>
    state.draft?.sessionId === sessionId ? state.draft : EMPTY_SELECTION;
}
