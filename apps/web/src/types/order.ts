import type { LocalizedTextDto } from "./catalog";
import type { RefundStatus } from "./payment";
import type { TicketStatus } from "./ticket";

/** Booking lifecycle and accumulated refunds are independent (cancellation flow 1.5). */
export type BuyerOrderStatus =
  "DRAFT" | "PENDING_PAYMENT" | "PAID" | "CANCELLATION_PENDING" | "CANCELLED";
export type OrderRefundStatus =
  "NONE" | "PENDING" | "PARTIALLY_REFUNDED" | "FULLY_REFUNDED";
export type OrderFilter = "all" | "pending" | "paid" | "cancelled" | "refunded";

/** Buyer read model, composed by the gateway from Booking, Payment and Ticketing snapshots. */
export interface BuyerOrderDto {
  id: string;
  status: BuyerOrderStatus;
  refund_status: OrderRefundStatus;
  currency: "VND";
  created_at: string;
  paid_at: string | null;
  expires_at: string | null;
  /** Null fields are not sent by the order read yet; the screens leave them out. */
  event: {
    id: string;
    /** Null when the event is no longer in the Booking read model. */
    name: LocalizedTextDto | null;
    organizer_name: string | null;
    venue_name: LocalizedTextDto | null;
    venue_address: LocalizedTextDto | null;
  };
  session: { id: string; starts_at: string };
  pricing: {
    subtotal_amount: number;
    discount_amount: number;
    payable_amount: number;
    voucher: { code: string } | null;
  };
  items: BuyerOrderItemDto[];
  recipient: {
    full_name: string | null;
    email: string | null;
    phone: string | null;
  };
  payment: {
    provider_trans_id: string | null;
    method_name: string;
    /** Gateway-provided payment URL; offered only while this payment remains valid. */
    pay_url: string | null;
    expires_at: string | null;
  } | null;
  refunds: OrderRefundDto[];
  /** Gateway decides whether the order has issued tickets eligible to resend. */
  can_resend_tickets: boolean;
}

/** One row of the order history: what `GET /orders` sends for each order. */
export type BuyerOrderListItemDto = Pick<
  BuyerOrderDto,
  "id" | "status" | "refund_status" | "currency" | "created_at" | "paid_at" | "expires_at" | "event" | "session"
> & { pricing: Pick<BuyerOrderDto["pricing"], "payable_amount"> };

/** One order item; ticket_id remains null until Ticketing issues the ticket. */
export interface BuyerOrderItemDto {
  id: string;
  ticket_id: string | null;
  ticket_class_name: LocalizedTextDto;
  seat_label: string | null;
  quantity: number;
  list_price: number;
  sale_price: number;
  discount_allocated: number;
  paid_price: number;
  status: "VALID" | "CANCELLED";
  ticket_status: TicketStatus | null;
  ticket_refund_status: RefundStatus | null;
}

export interface OrderRefundDto {
  id: string;
  refund_amount: number;
  source_type:
    | "BUYER_ORDER_CANCELLATION"
    | "ORGANIZER_CANCELLATION"
    | "LATE_PAYMENT_RECOVERY";
  reason:
    | "TICKET_CANCELLED"
    | "SESSION_CANCELLED"
    | "EVENT_CANCELLED"
    | "LATE_PAYMENT";
  status: RefundStatus | "SUPERSEDED";
  created_at: string;
  completed_at: string | null;
}

/** Notification response; the server owns the resend cooldown. */
export interface TicketEmailReceiptDto {
  notificationId: string;
  email: string;
  sentAt: string;
  nextAllowedAt: string;
}
