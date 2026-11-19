import type { LocalizedTextDto } from "./catalog";
import type { BuyerOrderStatus } from "./order";
import type { PaymentTransactionStatus } from "./payment";
import type { TicketStatus } from "./ticket";

// Payloads of the Booking order reads as the service sends them today (docs/09-apis/requests/
// booking/11 and 12; `OrderSummaryResponse`, `OrderResponse`). They are camelCase and carry less
// than the order screens show; `lib/orders/order-api-mappers.ts` turns them into `BuyerOrderDto`.

/** One element of `data.content` of `GET /api/v1/orders`. */
export interface ApiOrderSummary {
  orderId: string;
  status: BuyerOrderStatus;
  eventId: string;
  /** Null when the event is no longer in the Booking read model. */
  eventName: LocalizedTextDto | null;
  /** Null when the event is not in the read model or Catalog sent no venue. */
  venueName: LocalizedTextDto | null;
  venueAddress: LocalizedTextDto | null;
  sessionId: string;
  sessionNo: number | null;
  /** UTC ISO 8601. */
  sessionStartAt: string;
  /** Tickets of the order, cancelled ones included. */
  ticketCount: number;
  payableAmount: number;
  currency: string;
  createdAt: string;
  expiresAt: string | null;
  paidAt: string | null;
}

/** One ticket of `ApiOrder.items`. */
export interface ApiOrderItem {
  orderItemId: string;
  ticketTypeId: string;
  ticketTypeName: string;
  seatType: "NUMBERED" | "GA";
  seatId: string | null;
  seatLabel: string | null;
  listPrice: number;
  salePrice: number;
  discountAllocated: number;
  paidPrice: number;
  status: "VALID" | "CANCELLED";
  /** Ticket issued for this item; null until the order is paid and Ticketing issued it. */
  ticketId: string | null;
  ticketStatus: TicketStatus | null;
}

/** `ApiOrder.payment`: the payments of the order folded into one state (booking 12). */
export interface ApiOrderPayment {
  /** `SUCCESS` when any transaction succeeded, else `PENDING` while one waits, else the latest one. */
  status: PaymentTransactionStatus;
  methodCode: string;
  methodName: string | null;
  /** Only when `status` is `SUCCESS`. */
  providerTransId: string | null;
  /** Provider page; only while `status` is `PENDING`. */
  payUrl: string | null;
  /** End of the payment window; only while `status` is `PENDING`. */
  expiresAt: string | null;
}

/** `data` of `GET /api/v1/orders/{orderId}`. */
export interface ApiOrder {
  orderId: string;
  reservationId: string | null;
  status: BuyerOrderStatus;
  eventId: string;
  eventName: LocalizedTextDto | null;
  venueName: LocalizedTextDto | null;
  venueAddress: LocalizedTextDto | null;
  sessionId: string;
  sessionNo: number | null;
  sessionStartAt: string;
  /** Null when the session is no longer in the Booking read model. */
  sessionEndAt: string | null;
  createdAt: string;
  expiresAt: string | null;
  /** Seconds left to pay, 0 once the order is not `PENDING_PAYMENT` or the time ended. */
  remainingSeconds: number;
  paidAt: string | null;
  cancelledAt: string | null;
  currency: string;
  recipient: { fullName: string | null; email: string | null; phone: string | null };
  voucherCode: string | null;
  subtotalAmount: number;
  organizerDiscountAmount: number;
  platformDiscountAmount: number;
  discountAmount: number;
  payableAmount: number;
  items: ApiOrderItem[];
  /** Gateway clock when it answered (UTC ISO 8601), for the countdown. */
  serverTime: string;
  /** Null before a payment session was opened, or when Payment could not answer. */
  payment: ApiOrderPayment | null;
}
