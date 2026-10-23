import type { DraftTicketClass, DraftZone } from "./event-ticketing";

/** Check whether class quantities can fit their permitted zones, including overlapping subsets.
 * The residual network represents allocation feasibility only; it never assigns actual seats.
 */
export function unallocatedTicketClasses(classes: DraftTicketClass[], zones: DraftZone[]): number[] {
  const sink = classes.length + zones.length + 1;
  const residual = Array.from({ length: sink + 1 }, () => Array<number>(sink + 1).fill(0));
  classes.forEach((item, index) => {
    const quantity = item.totalQuantity ?? 0;
    if (!Number.isSafeInteger(quantity) || quantity <= 0) return;
    residual[0][index + 1] = quantity;
    zones.forEach((zone, zoneIndex) => {
      if (item.zones.includes(zone.id) && zone.type === (item.seatType === "NUMBERED" ? "SEATED" : "GA")) residual[index + 1][classes.length + zoneIndex + 1] = quantity;
    });
  });
  zones.forEach((zone, index) => {
    const capacity = zone.type === "GA" ? zone.capacity ?? 0 : zone.seatCount;
    residual[classes.length + index + 1][sink] = Number.isSafeInteger(capacity) && capacity > 0 ? capacity : 0;
  });
  while (true) {
    const previous = Array<number>(sink + 1).fill(-1);
    previous[0] = 0;
    const queue = [0];
    for (let cursor = 0; cursor < queue.length && previous[sink] === -1; cursor++) {
      const node = queue[cursor];
      for (let next = 1; next <= sink; next++) if (previous[next] === -1 && residual[node][next] > 0) { previous[next] = node; queue.push(next); }
    }
    if (previous[sink] === -1) break;
    let flow = Number.MAX_SAFE_INTEGER;
    for (let node = sink; node !== 0; node = previous[node]) flow = Math.min(flow, residual[previous[node]][node]);
    for (let node = sink; node !== 0; node = previous[node]) { residual[previous[node]][node] -= flow; residual[node][previous[node]] += flow; }
  }
  const blocked = new Set<number>();
  classes.forEach((_, index) => { if (residual[0][index + 1] > 0) blocked.add(index); });
  // Report all classes competing for the blocked allocation, including earlier classes that fit.
  const affectedZones = new Set<string>();
  let previousSize = -1;
  while (previousSize !== blocked.size) {
    previousSize = blocked.size;
    blocked.forEach((index) => classes[index].zones.forEach((id) => affectedZones.add(id)));
    classes.forEach((item, index) => { if (item.zones.some((id) => affectedZones.has(id))) blocked.add(index); });
  }
  return [...blocked];
}
