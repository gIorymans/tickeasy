import type { StatusTone } from "./status-tone";
import type { OrgEvent, OrgEventState, OrgEventStatusDto } from "@/types/organization";

/**
 * Combines `events.status` with `isSalePaused`: a paused event keeps `PUBLISHED` as its
 * lifecycle status (catalog-service 2.5), but the workspace shows it as "Tạm dừng bán".
 */
export function toOrgEventState(status: OrgEventStatusDto, isSalePaused: boolean): OrgEventState {
  if (status === "PUBLISHED") return isSalePaused ? "SALE_PAUSED" : "ON_SALE";
  if (status === "APPROVED" && isSalePaused) return "SALE_PAUSED";
  return status;
}

/** Status tag tone per state (ORGANIZATION_DESIGN.md Components, status tags). */
export const EVENT_STATE_TONE: Record<OrgEventState, StatusTone> = {
  DRAFT: "neutral",
  PENDING_APPROVAL: "waiting",
  APPROVED: "neutral",
  REJECTED: "negative",
  ON_SALE: "positive",
  SALE_PAUSED: "attention",
  COMPLETED: "neutral",
  CANCELLED: "negative",
};

/**
 * Session shown in the date stub: the nearest one that has not started yet, or the last
 * session once every session is over (ORGANIZATION_DESIGN.md, event header).
 * Cancelled sessions are skipped unless every session was cancelled.
 * @param now current time, injected so the choice is testable
 */
export function pickStubSession(event: OrgEvent, now: Date): OrgEvent["sessions"][number] | null {
  const active = event.sessions.filter((session) => session.status !== "CANCELLED");
  const candidates = [...(active.length > 0 ? active : event.sessions)].sort(
    (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt),
  );
  const upcoming = candidates.find((session) => Date.parse(session.startsAt) >= now.getTime());
  return upcoming ?? candidates.at(-1) ?? null;
}

/** Sessions counted in "+N suất" and in the meta line: every session that was not cancelled. */
export function countActiveSessions(event: OrgEvent): number {
  return event.sessions.filter((session) => session.status !== "CANCELLED").length;
}

/** The one main action of the event header for each state; other states have none. */
export type EventPrimaryActionKind = "submit" | "resubmit" | "pause" | "resume";

export function getEventPrimaryAction(state: OrgEventState): EventPrimaryActionKind | null {
  switch (state) {
    case "DRAFT":
      return "submit";
    case "REJECTED":
      return "resubmit";
    case "ON_SALE":
      return "pause";
    case "SALE_PAUSED":
      return "resume";
    default:
      return null;
  }
}
