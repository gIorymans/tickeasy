import type { OrganizerApplicationStatus, SettlementStatus } from "@/types/admin";

/** The five fixed tones of `status-tag-*` (ADMIN_DESIGN.md Components, status tags). */
export type AdminStatusTone = "info" | "warning" | "success" | "danger" | "neutral";

/** Tone per organizer application status; names come from business rule 3.3. */
export const ORGANIZER_APPLICATION_TONE: Record<OrganizerApplicationStatus, AdminStatusTone> = {
  DRAFT: "neutral",
  SUBMITTED: "info",
  REVIEWING: "info",
  NEEDS_INFO: "warning",
  APPROVED: "success",
  REJECTED: "danger",
  EXPIRED: "neutral",
};

/** Tone per settlement status (analytics `settlements.status`). */
export const SETTLEMENT_TONE: Record<SettlementStatus, AdminStatusTone> = {
  CALCULATED: "info",
  ON_HOLD: "warning",
  APPROVED: "info",
  PARTIALLY_PAID: "warning",
  PAID: "success",
  CANCELLED: "neutral",
};
