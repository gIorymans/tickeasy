import type { DraftTicketClass } from "@/lib/organization/event-ticketing";

export type DiscountType = "PERCENTAGE" | "FIXED_AMOUNT";
export type PromotionStatus = "DRAFT" | "ACTIVE" | "PAUSED" | "EXHAUSTED" | "EXPIRED";

/** Organizer editor projection; extended conditions await the Booking Gateway contract. */
export interface VoucherValues {
  code: string;
  discount_type: DiscountType;
  discount_value: number | null;
  max_discount_amount: number | null;
  valid_from: string | null;
  valid_until: string | null;
  max_usage: number | null;
  per_account_limit: number | null;
  minimum_order_amount: number | null;
  ticket_class_ids: string[];
  scope: "EVENT" | "TICKET_CLASSES";
  exclude_automatic_offers: boolean;
}

export interface OrgVoucherDto extends VoucherValues {
  id: string;
  event_id: string;
  sponsor_type: "ORGANIZER";
  currency: "VND";
  used_count: number;
  publication: "DRAFT" | "PUBLISHED";
  is_active: boolean;
}

export interface GroupOfferValues {
  ticket_class_id: string;
  minimum_quantity: number | null;
  discount_type: DiscountType;
  discount_value: number | null;
}

export interface OrgGroupOfferDto extends GroupOfferValues { id: string }

export interface OrgPromotionsDto {
  vouchers: OrgVoucherDto[];
  group_offers: OrgGroupOfferDto[];
  ticket_classes: DraftTicketClass[];
  fee_rate_bp: number | null;
}
