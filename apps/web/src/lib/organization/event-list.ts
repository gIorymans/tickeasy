import type { OrgEventListItem, OrgEventState } from "@/types/organization";
import { pickStubSession } from "./event-state";

export const EVENT_FILTER_STATES: readonly OrgEventState[] = [
  "ON_SALE", "SALE_PAUSED", "APPROVED", "DRAFT", "PENDING_APPROVAL", "REJECTED", "COMPLETED", "CANCELLED",
];
export const EVENT_GROUP_KEYS = ["attention", "upcoming", "drafts", "completed", "cancelled"] as const;
export type OrgEventGroupKey = (typeof EVENT_GROUP_KEYS)[number];
export type OrgEventFilter = OrgEventState | "all";

/** Accents and case are ignored when looking up Vietnamese event names. */
export function normalizeEventName(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLocaleLowerCase().trim();
}

/** Attention wins over lifecycle, so an event occurs in exactly one group. */
export function eventGroupOf(event: OrgEventListItem, canViewFinance: boolean): OrgEventGroupKey {
  if (event.state === "REJECTED" || event.changeRequest?.status === "REJECTED" ||
    (canViewFinance && event.settlementStatus === "ON_HOLD")) return "attention";
  if (event.state === "COMPLETED") return "completed";
  if (event.state === "CANCELLED") return "cancelled";
  if (event.state === "DRAFT" || event.state === "PENDING_APPROVAL") return "drafts";
  return "upcoming";
}

/** Groups the filtered ledger, sorting live events by the nearest scheduled performance. */
export function groupOrgEvents(events: OrgEventListItem[], canViewFinance: boolean, now: Date) {
  return EVENT_GROUP_KEYS.map((key) => ({
    key,
    events: events.filter((event) => eventGroupOf(event, canViewFinance) === key).sort((a, b) => {
      const aDate = pickStubSession(a, now)?.startsAt;
      const bDate = pickStubSession(b, now)?.startsAt;
      const direction = key === "completed" || key === "cancelled" ? -1 : 1;
      return direction * ((aDate ? Date.parse(aDate) : Infinity) - (bDate ? Date.parse(bDate) : Infinity));
    }),
  })).filter((group) => group.events.length > 0);
}
