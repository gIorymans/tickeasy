import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import { ORDER_ERROR_CODES } from "@/config/orders";
import type { ApiResponse, PaginationMeta } from "@/lib/api/types";
import type { ServerTimeMeta } from "@/types/booking";
import type {
  BuyerOrderDto,
  OrderFilter,
  OrderRefundDto,
  TicketEmailReceiptDto,
} from "@/types/order";
import { readState } from "./booking.mock";
import {
  findMockCancellation,
  mockCancellationStatus,
} from "./cancellation-state.mock";
import { mockGetEventDetail } from "./event-detail.mock";
import { readMockCookie } from "./mock-utils";
import { mockGetOrder } from "./payment.mock";
import { assertMockSession, mockGetCurrentAccount } from "./session.mock";
import {
  assertMockOnline,
  findMockOrder,
  mockGetPastTickets,
  mockGetUpcomingTickets,
} from "./tickets.mock";

export const MOCK_ORDERS_COOKIE = "tickeasy_mock_orders";
export const MOCK_ORDERS_SCENARIOS = [
  {
    value: "normal",
    label: "Đủ trạng thái, nhiều trang và lịch sử hoàn tiền",
  },
  { value: "empty", label: "Chưa có đơn hàng" },
  { value: "slow", label: "Tải chậm 3 giây" },
  { value: "error", label: "Không tải được đơn hàng" },
  { value: "email-error", label: "Gửi lại email thất bại" },
] as const;

const HOUR_MS = 3_600_000;
const EMAIL_COOLDOWN_MS = 60_000;
const EMAIL_STORAGE_KEY = "tickeasy_mock_order_email_times";

/** Simulated latency used by the service; no latency logic lives in JSX. */
export function mockOrdersLatencyMs(): number {
  return readMockCookie(MOCK_ORDERS_COOKIE) === "slow" ? 3_000 : 350;
}

function assertAvailable(): void {
  assertMockOnline();
  assertMockSession();
  if (readMockCookie(MOCK_ORDERS_COOKIE) === "error") {
    throw new ApiError(
      ORDER_ERROR_CODES.unavailable,
      "Mock orders unavailable",
      503,
    );
  }
}

function serverMeta(): ServerTimeMeta {
  return { server_time: new Date().toISOString() };
}

function iso(epoch: number): string {
  return new Date(epoch).toISOString();
}

function fromTickets(orderId: string): BuyerOrderDto | null {
  const snapshot = findMockOrder(orderId);
  const first = snapshot?.tickets[0];
  if (!snapshot || !first) return null;
  const detail = mockGetEventDetail(snapshot.slug).data;
  const account = mockGetCurrentAccount().data;
  const cancellation = findMockCancellation(orderId);
  const cancellationStatus = cancellation
    ? mockCancellationStatus(cancellation)
    : null;
  const paid = snapshot.tickets.reduce(
    (sum, ticket) => sum + ticket.paid_price,
    0,
  );
  const discount = snapshot.voucher?.discountAmount ?? 0;
  const createdAt = Math.min(
    Date.parse(first.session.starts_at) - 30 * 24 * HOUR_MS,
    Math.floor(Date.now() / HOUR_MS) * HOUR_MS - 24 * HOUR_MS,
  );
  const refundTickets = snapshot.tickets.filter((ticket) => ticket.refund);
  const refundAmount = refundTickets.reduce(
    (sum, ticket) => sum + (ticket.refund?.refund_amount ?? 0),
    0,
  );
  const refundState = refundTickets.some(
    (ticket) => ticket.refund?.status === "FAILED",
  )
    ? "FAILED"
    : refundTickets.some((ticket) => ticket.refund?.status === "PENDING")
      ? "PENDING"
      : "SUCCESS";
  const refundReason = refundTickets[0]?.refund?.reason;
  const refunds: OrderRefundDto[] = refundReason
    ? [
        {
          id: `${orderId}-refund`,
          refund_amount: cancellation?.refundAmount ?? refundAmount,
          source_type:
            refundReason === "TICKET_CANCELLED"
              ? "BUYER_ORDER_CANCELLATION"
              : refundReason === "LATE_PAYMENT"
                ? "LATE_PAYMENT_RECOVERY"
                : "ORGANIZER_CANCELLATION",
          reason: refundReason,
          status: refundState,
          created_at: iso(cancellation?.requestedAt ?? createdAt + HOUR_MS),
          completed_at:
            refundState === "SUCCESS"
              ? iso(
                  cancellation
                    ? cancellation.requestedAt + 8_000
                    : createdAt + 2 * HOUR_MS,
                )
              : null,
        },
      ]
    : [];
  const refunded = refunds
    .filter((refund) => refund.status === "SUCCESS")
    .reduce((sum, refund) => sum + refund.refund_amount, 0);
  const isCancelling =
    cancellationStatus !== null && cancellationStatus !== "COMPLETED";
  const cancelled = snapshot.tickets.every(
    (ticket) => ticket.status === "VOIDED",
  );
  return {
    id: orderId,
    status: isCancelling
      ? "CANCELLATION_PENDING"
      : cancelled
        ? "CANCELLED"
        : "PAID",
    refund_status: refunds.some((refund) => refund.status !== "SUCCESS")
      ? "PENDING"
      : refunded > 0
        ? refunded >= paid
          ? "FULLY_REFUNDED"
          : "PARTIALLY_REFUNDED"
        : "NONE",
    currency: "VND",
    created_at: iso(createdAt),
    paid_at: iso(createdAt + 120_000),
    expires_at: null,
    event: {
      id: first.event.id,
      slug: snapshot.slug,
      name: first.event.name,
      venue_name: first.event.venue_name,
      venue_address: detail.venue.address,
      organizer_name: detail.organizer.display_name,
    },
    session: first.session,
    pricing: {
      subtotal_amount: paid + discount,
      group_discount_amount: 0,
      voucher: snapshot.voucher
        ? { code: snapshot.voucher.code, discount_amount: discount }
        : null,
      discount_amount: discount,
      payable_amount: paid,
    },
    items: snapshot.tickets.map((ticket, index) => {
      return {
        id: `${orderId}-${index}`,
        ticket_id: ticket.id,
        ticket_class_name: ticket.ticket_class_name,
        seat_label:
          ticket.seat_row && ticket.seat_number
            ? `${ticket.seat_row}${ticket.seat_number}`
            : null,
        quantity: 1,
        list_price: ticket.list_price,
        sale_price: ticket.sale_price,
        discount_allocated: ticket.discount_allocated,
        paid_price: ticket.paid_price,
        status: ticket.status === "VOIDED" ? "CANCELLED" : "VALID",
        ticket_status: ticket.status,
        ticket_refund_status: ticket.refund?.status ?? null,
      };
    }),
    recipient: {
      full_name: account.full_name,
      email: account.email,
      phone: account.phone,
    },
    payment: {
      transaction_id: `txn-${orderId}`,
      provider_trans_id: `MM${orderId.replaceAll("-", "").slice(-16)}`,
      method_name: "MoMo",
      pay_url: null,
      expires_at: null,
    },
    refunds,
    can_resend_tickets: !isCancelling && !cancelled,
  };
}

function fromStored(orderId: string): BuyerOrderDto | null {
  const state = readState();
  const stored = Object.values(state.orders).find(
    (entry) => entry.response.order.id === orderId,
  );
  if (!stored?.snapshot) return null;
  const dto = mockGetOrder(orderId).data;
  const detail = mockGetEventDetail(dto.event.slug).data;
  const recipient = state.recipients[stored.reservationId];
  const payment = stored.response.payment;
  const expiresAt = stored.response.order.expires_at;
  const refund = dto.refund;
  let allocated = 0;
  const items = dto.items.map((item, index) => {
    const discount =
      index === dto.items.length - 1
        ? dto.pricing.discount_amount - allocated
        : Math.floor(
            (dto.pricing.discount_amount * item.amount) /
              Math.max(1, dto.pricing.subtotal_amount),
          );
    allocated += discount;
    return {
      id: `${dto.id}-${index}`,
      ticket_id: null,
      ticket_class_name: item.ticket_class_name,
      seat_label: item.seat_label,
      quantity: item.quantity,
      list_price: item.list_price,
      sale_price: item.sale_price,
      discount_allocated: discount,
      paid_price: item.amount - discount,
      status:
        dto.status === "CANCELLED" || dto.status === "REFUNDED"
          ? ("CANCELLED" as const)
          : ("VALID" as const),
      ticket_status: null,
      ticket_refund_status: null,
    };
  });
  return {
    id: dto.id,
    status: dto.status === "REFUNDED" ? "CANCELLED" : dto.status,
    refund_status: refund
      ? refund.status === "SUCCESS"
        ? "FULLY_REFUNDED"
        : "PENDING"
      : "NONE",
    currency: "VND",
    created_at: iso(Date.parse(expiresAt) - 10 * 60_000),
    paid_at:
      dto.paid_at ??
      (dto.payment?.status === "SUCCESS" &&
      state.paymentOutcomes[payment.transaction_id]
        ? iso(state.paymentOutcomes[payment.transaction_id]!.decidedAt)
        : null),
    expires_at: expiresAt,
    event: { ...dto.event, organizer_name: detail.organizer.display_name },
    session: dto.session,
    pricing: dto.pricing,
    items,
    recipient: {
      full_name: recipient?.full_name ?? null,
      email: dto.contact_email,
      phone: recipient?.phone ?? null,
    },
    payment: {
      transaction_id: payment.transaction_id,
      provider_trans_id:
        dto.payment?.status === "SUCCESS" ? payment.transaction_id : null,
      method_name: "MoMo",
      pay_url: dto.status === "PENDING_PAYMENT" ? payment.pay_url : null,
      expires_at: payment.expires_at,
    },
    refunds: refund
      ? [
          {
            id: `${dto.id}-refund`,
            refund_amount: refund.refund_amount,
            source_type: "LATE_PAYMENT_RECOVERY",
            reason: "LATE_PAYMENT",
            status: refund.status,
            created_at: expiresAt,
            completed_at: refund.status === "SUCCESS" ? expiresAt : null,
          },
        ]
      : [],
    // The existing booking mock does not issue ticket IDs. Never invent working detail links.
    can_resend_tickets: false,
  };
}

/** One buyer order. Existing checkout orders always use the same payment mock as TASK 10. */
export function mockGetBuyerOrder(
  orderId: string,
): ApiResponse<BuyerOrderDto, ServerTimeMeta> {
  assertAvailable();
  const data =
    readMockCookie(MOCK_ORDERS_COOKIE) === "empty"
      ? null
      : (fromStored(orderId) ?? fromTickets(orderId));
  if (!data)
    throw new ApiError(API_ERROR_CODES.orderNotFound, "Order not found", 404);
  return { data, meta: serverMeta() };
}

/** Paginated buyer-only history, newest order first. */
export function mockGetBuyerOrders(
  filter: OrderFilter,
  page: number,
  pageSize: number,
): ApiResponse<BuyerOrderDto[], PaginationMeta & ServerTimeMeta> {
  assertAvailable();
  let data: BuyerOrderDto[] = [];
  if (readMockCookie(MOCK_ORDERS_COOKIE) !== "empty") {
    const ids = new Set([
      ...mockGetUpcomingTickets().data.map((ticket) => ticket.order_id),
      ...mockGetPastTickets(1, 100).data.map((ticket) => ticket.order_id),
      ...Object.values(readState().orders).map(
        (entry) => entry.response.order.id,
      ),
    ]);
    data = [...ids].flatMap((id) => {
      const order = fromStored(id) ?? fromTickets(id);
      return order ? [order] : [];
    });
  }
  data = data.filter(
    (order) =>
      filter === "all" ||
      (filter === "pending" &&
        (order.status === "PENDING_PAYMENT" || order.status === "DRAFT")) ||
      (filter === "paid" && order.status === "PAID") ||
      (filter === "cancelled" &&
        (order.status === "CANCELLED" ||
          order.status === "CANCELLATION_PENDING")) ||
      (filter === "refunded" &&
        (order.refund_status === "FULLY_REFUNDED" ||
          order.refund_status === "PARTIALLY_REFUNDED")),
  );
  data.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const start = (page - 1) * pageSize;
  return {
    data: data.slice(start, start + pageSize),
    meta: {
      ...serverMeta(),
      total: data.length,
      page,
      page_size: pageSize,
      has_next: start + pageSize < data.length,
    },
  };
}

/** Queues another email and applies the same server-owned cooldown across page reloads. */
export function mockResendOrderTickets(
  orderId: string,
): ApiResponse<TicketEmailReceiptDto> {
  const order = mockGetBuyerOrder(orderId).data;
  if (!order.can_resend_tickets || !order.recipient.email) {
    throw new ApiError(
      ORDER_ERROR_CODES.ticketsUnavailable,
      "Order has no tickets to send",
      409,
    );
  }
  if (readMockCookie(MOCK_ORDERS_COOKIE) === "email-error") {
    throw new ApiError(
      ORDER_ERROR_CODES.emailUnavailable,
      "Mock email unavailable",
      503,
    );
  }
  const storageKey = `${EMAIL_STORAGE_KEY}:${orderId}`;
  const nextAllowed = Number(sessionStorage.getItem(storageKey) ?? 0);
  if (Date.now() < nextAllowed)
    throw new ApiError(
      ORDER_ERROR_CODES.emailRateLimited,
      "Wait before resending",
      429,
    );
  const sentAt = Date.now();
  sessionStorage.setItem(storageKey, String(sentAt + EMAIL_COOLDOWN_MS));
  return {
    data: {
      email: order.recipient.email,
      sent_at: iso(sentAt),
      next_allowed_at: iso(sentAt + EMAIL_COOLDOWN_MS),
    },
    meta: {},
  };
}
