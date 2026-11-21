import type { AccountStatus } from "@/types/account";
import type {
  DebtStatus,
  EventReviewStatus,
  EventReviewType,
  LegalChangeStatus,
  LegalChangeType,
  OrganizationEventState,
  OrganizationStatus,
  PromotionStatus,
  OrganizerApplicationStatus,
  SettlementStatus,
} from "@/types/admin";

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

/** Tone per legal change status (business rule 3.5). */
export const LEGAL_CHANGE_TONE: Record<LegalChangeStatus, AdminStatusTone> = {
  SUBMITTED: "info",
  REVIEWING: "info",
  NEEDS_INFO: "warning",
  APPROVED: "success",
  REJECTED: "danger",
};

/** Tone per legal change type tag. */
export const LEGAL_CHANGE_TYPE_TONE: Record<LegalChangeType, AdminStatusTone> = {
  LEGAL_INFO: "info",
  PAYOUT_ACCOUNT: "warning",
  REPRESENTATIVE: "neutral",
  COMBINED: "info",
  NONE: "neutral",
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

/** Tone per event review status (TASK 07). */
export const EVENT_REVIEW_TONE: Record<EventReviewStatus, AdminStatusTone> = {
  NEW_SUBMITTED: "info",
  CHANGE_SUBMITTED: "warning",
  APPROVED: "success",
  REJECTED: "danger",
};

/** Tone per event review request type. */
export const EVENT_REVIEW_TYPE_TONE: Record<EventReviewType, AdminStatusTone> = {
  NEW_EVENT: "info",
  IMPORTANT_CHANGE: "warning",
};

/** Tone per debt status (TASK 12). */
export const DEBT_TONE: Record<DebtStatus, AdminStatusTone> = {
  UNPAID: "warning",
  PARTIALLY_PAID: "warning",
  PAID: "success",
  CANCELLED: "neutral",
};

/** Tone per organization status (business rule 3.6). */
export const ORGANIZATION_TONE: Record<OrganizationStatus, AdminStatusTone> = {
  ACTIVE: "success",
  SUSPENDED: "danger",
};

/** Tone per sale state of an organization's event (TASK 13). */
export const ORGANIZATION_EVENT_TONE: Record<OrganizationEventState, AdminStatusTone> = {
  ON_SALE: "success",
  SALE_PAUSED: "warning",
  PENDING_APPROVAL: "info",
  DRAFT: "neutral",
  COMPLETED: "neutral",
  CANCELLED: "neutral",
};

/** Tone per account status (business rule 2.3); `INACTIVE` is shown as "Đã khóa". */
export const ACCOUNT_TONE: Record<AccountStatus, AdminStatusTone> = {
  ACTIVE: "success",
  INACTIVE: "danger",
};

/** Tone per voucher status (ADMIN_DESIGN.md: "Tạm dừng (mã giảm giá)" is a warning). */
export const PROMOTION_TONE: Record<PromotionStatus, AdminStatusTone> = {
  ACTIVE: "success",
  PAUSED: "warning",
  EXHAUSTED: "neutral",
  EXPIRED: "neutral",
  DRAFT: "info",
};
