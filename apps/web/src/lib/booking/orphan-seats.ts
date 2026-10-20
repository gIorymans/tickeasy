import type { Seat } from "@/types/booking";

/**
 * Orphan seat check of booking-reservation-business 2.1: the buyer may not leave exactly one empty
 * seat between seats that are taken (sold, held by others or picked) or between a picked seat and
 * the row edge or an aisle. Only gaps next to the buyer's own seats are reported, since a single
 * seat left by other buyers is not something this buyer can fix.
 * Seats are adjacent when they share a row (`y`) and their `x` differ by 1; a gap in `x` is an aisle.
 * @param seats every seat of one or more zones, with current availability
 * @param selectedIds seats the buyer picked
 * @returns the empty seats the selection would leave alone, in row then seat order
 */
export function findOrphanSeats(seats: readonly Seat[], selectedIds: ReadonlySet<string>): Seat[] {
  const rows = new Map<string, Seat[]>();
  for (const seat of seats) {
    const key = `${seat.zoneId}|${seat.y}`;
    const row = rows.get(key);
    if (row) row.push(seat);
    else rows.set(key, [seat]);
  }

  const orphans: Seat[] = [];
  for (const row of rows.values()) {
    row.sort((a, b) => a.x - b.x);
    row.forEach((seat, index) => {
      if (!seat.isAvailable || selectedIds.has(seat.id)) return;
      const left = row[index - 1];
      const right = row[index + 1];
      const leftNeighbour = left && left.x === seat.x - 1 ? left : null;
      const rightNeighbour = right && right.x === seat.x + 1 ? right : null;
      // A missing neighbour is the row edge or an aisle, which blocks like a taken seat.
      const isTaken = (neighbour: Seat | null) =>
        neighbour === null || !neighbour.isAvailable || selectedIds.has(neighbour.id);
      const touchesSelection =
        (leftNeighbour !== null && selectedIds.has(leftNeighbour.id)) ||
        (rightNeighbour !== null && selectedIds.has(rightNeighbour.id));
      if (touchesSelection && isTaken(leftNeighbour) && isTaken(rightNeighbour)) orphans.push(seat);
    });
  }
  return orphans.sort((a, b) => a.zoneId.localeCompare(b.zoneId) || a.y - b.y || a.x - b.x);
}
