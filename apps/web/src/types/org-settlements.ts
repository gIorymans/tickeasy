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
  ticket_class_name: string | null;
  quantity: number | null;
  unit_price: number | null;
  amount: number;
  description: string | null;
}

/** Gateway projection of analytics settlements and catalog event snapshots. */
export interface OrgSettlementDto {
  id: string;
  event_id: string;
  event_name: string;
  status: OrgSettlementStatus;
  currency: "VND";
  last_session_ends_at: string | null;
  calculated_at: string | null;
  finalized_at: string | null;
  payout_due_at: string | null;
  fee_rate_bp: number;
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
  debt: {
    id: string;
    amount: number;
    reason: "EVENT_CANCELLED_GATEWAY_FEE_COMPENSATION" | "BUYER_CANCELLATION_FEE_SHORTFALL";
    status: "UNPAID" | "PAID";
    settled_at: string | null;
    note: string | null;
  } | null;
}
