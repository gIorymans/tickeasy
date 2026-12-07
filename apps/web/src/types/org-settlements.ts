import type { OrgSettlementStatus } from "./organization";

/** Analytics settlement_lines.item_type; amounts are signed integer VND. */
export type SettlementLineType =
  | "TICKET_SALE" | "ORGANIZER_FUNDED_DISCOUNT" | "PLATFORM_FUNDED_DISCOUNT"
  | "PLATFORM_MARKETING_SUBSIDY" | "BUYER_CANCELLATION_RETENTION" | "PLATFORM_FEE"
  | "GATEWAY_PAYMENT_FEE" | "GATEWAY_REFUND_FEE" | "REFUND_TO_BUYER"
  | "ORGANIZER_CANCELLATION_LIABILITY";

export interface SettlementLineDto {
  id: string;
  item_type: SettlementLineType;
  /** Null on a sales line that covers every ticket class of the session. */
  ticket_class_name: string | null;
  session_name: string | null;
  quantity: number | null;
  unit_price: number | null;
  amount: number;
  description: string | null;
}

export type OrgDebtReason = "EVENT_CANCELLED_GATEWAY_FEE_COMPENSATION" | "BUYER_CANCELLATION_FEE_SHORTFALL";

/** Organizer debt of one settlement; only verified payments count towards `paid_amount`. */
export interface OrgSettlementDebtDto {
  id: string;
  amount: number;
  reason: OrgDebtReason;
  status: "UNPAID" | "PAID";
  paid_amount: number;
  remaining_amount: number;
  settled_at: string | null;
  note: string | null;
}

/** Workspace projection of an Analytics settlement joined with the Catalog event it belongs to. */
export interface OrgSettlementDto {
  id: string;
  event_id: string;
  event_name: string;
  status: OrgSettlementStatus;
  currency: "VND";
  /** End of the last session that was not cancelled (milestone D); null when every session was cancelled. */
  last_session_ends_at: string | null;
  calculated_at: string | null;
  finalized_at: string | null;
  payout_due_at: string | null;
  /** Null while Analytics does not expose the platform fee rate of the settlement. */
  fee_rate_bp: number | null;
  gross_amount: number;
  org_net_amount: number;
  organizer_receivable_amount: number;
  organizer_liability_amount: number;
  debt_amount: number;
  platform_discount_amount: number;
  on_hold_reason: string | null;
  note: string | null;
  lines: SettlementLineDto[];
  payouts: {
    id: string;
    amount: number;
    paid_at: string;
    bank_name: string;
    masked_account_number: string;
    bank_trans_ref: string;
  }[];
  debt: OrgSettlementDebtDto | null;
}

export type OrgDebtPaymentStatus = "PENDING_VERIFICATION" | "VERIFIED" | "REJECTED";

/** A transfer the organizer reported for a debt; it reduces the debt only once VERIFIED. */
export interface OrgDebtPaymentDto {
  id: string;
  amount: number;
  bank_trans_ref: string;
  paid_at: string;
  status: OrgDebtPaymentStatus;
  rejected_reason: string | null;
  note: string | null;
  recorded_at: string | null;
  verified_at: string | null;
}

export interface OrgDebtPaymentInput {
  amount: number;
  bankTransRef: string;
  /** ISO 8601 instant of the bank transfer. */
  paidAt: string;
  note: string;
  proof: File;
}
