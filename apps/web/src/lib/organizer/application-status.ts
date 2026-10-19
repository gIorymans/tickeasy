import type { StatusTone } from "@/lib/organization/status-tone";
import type { ApplicationStatus } from "@/types/organizer-application";

/** Status tag tone of each application status (ORGANIZATION_DESIGN.md, status tags). */
export const APPLICATION_STATUS_TONE: Record<ApplicationStatus, StatusTone> = {
  DRAFT: "neutral",
  SUBMITTED: "waiting",
  REVIEWING: "waiting",
  NEEDS_INFO: "attention",
  APPROVED: "positive",
  REJECTED: "negative",
  EXPIRED: "neutral",
};

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Whole days left until a deadline, rounded up: a deadline later today counts as 1 day.
 * Negative once the deadline has passed.
 * @param isoUtc deadline in UTC
 */
export function daysUntil(isoUtc: string, now: number = Date.now()): number {
  return Math.ceil((new Date(isoUtc).getTime() - now) / DAY_MS);
}
