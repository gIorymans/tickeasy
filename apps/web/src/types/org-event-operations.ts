/** Gateway projection for an irreversible cancellation, scoped to an event or one session. */
export interface OrgCancellationImpactDto {
  event_id: string;
  session_id: string | null;
  affected_tickets: number;
  refund_amount: number;
  estimated_gateway_fee_amount: number;
  currency: "VND";
  settlement_ends_at: string | null;
  changes_settlement_date: boolean;
}

/** Identity OTP challenge is bound to the operation scope and its announcement. */
export interface OrgCancellationChallengeDto {
  id: string;
  masked_destination: string;
  resend_after_seconds: number;
}

/** Booking refund-batch projection; counters refer to orders rather than individual tickets. */
export interface OrgCancellationRefundDto {
  id: string;
  session_id: string | null;
  session_ids: string[];
  announcement_text: string;
  created_at: string;
  status: "PREPARING" | "PROCESSING" | "COMPLETED" | "COMPLETED_WITH_FAILURES";
  total_items: number;
  succeeded_items: number;
  failed_items: number;
  total_additional_refund_amount: number;
  refunded_amount: number;
  currency: "VND";
}
