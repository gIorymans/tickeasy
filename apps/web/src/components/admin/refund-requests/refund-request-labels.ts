import type { AdminStatusTone } from "@/lib/admin/status";
import type { RefundRequestDto, RefundRequestStatus } from "@/types/refund-requests";

/** Queue tabs in review order: what waits for a decision first, finished requests last. */
export const REFUND_REQUEST_TABS = [
  "PENDING_APPROVAL",
  "APPROVED",
  "PROCESSING",
  "ACTION_REQUIRED",
  "COMPLETED",
  "REJECTED",
] as const satisfies readonly RefundRequestStatus[];

export const REFUND_REQUEST_TONE: Record<RefundRequestStatus, AdminStatusTone> = {
  PENDING_APPROVAL: "warning",
  APPROVED: "info",
  PROCESSING: "info",
  ACTION_REQUIRED: "danger",
  COMPLETED: "success",
  REJECTED: "neutral",
};

/** Event name in the admin language, falling back to the other language. */
export function refundEventName(request: RefundRequestDto, locale: string): string | null {
  const name = request.eventName;
  if (!name) return null;
  return (locale === "en" ? name.en ?? name.vi : name.vi ?? name.en) ?? null;
}
