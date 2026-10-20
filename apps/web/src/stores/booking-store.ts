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
}

function draftOf(state: BookingState, sessionId: string): BookingDraft {
  return state.draft?.sessionId === sessionId ? state.draft : { sessionId, seats: [], quantities: {} };
}

export const useBookingStore = create<BookingState>()(
  persist(
    (set) => ({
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
    }),
    {
      name: STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => (typeof window === "undefined" ? NO_STORAGE : window.sessionStorage)),
      partialize: (state) => ({ draft: state.draft, reservation: state.reservation }),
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

/** Forgets the stored selection and hold of this tab (dev mock panel, before a scenario starts). */
export function clearStoredBookingFlow(): void {
  void useBookingStore.persist.clearStorage();
}
