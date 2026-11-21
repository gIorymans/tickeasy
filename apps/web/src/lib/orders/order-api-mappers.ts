import type { LocalizedTextDto } from "@/types/catalog";
import type { BuyerOrderDto, BuyerOrderItemDto, BuyerOrderListItemDto } from "@/types/order";
import type { ApiOrder, ApiOrderItem, ApiOrderSummary } from "@/types/order-api";

function currencyOf(currency: string): "VND" {
  // The services only sell in VND (pricing-fee-business); anything else is a contract change.
  if (currency !== "VND") throw new Error(`Unsupported order currency: ${currency}`);
  return "VND";
}

/** The organizer name is not sent by the order reads yet; the screens leave it out. */
function eventDetailsOf(order: Pick<ApiOrderSummary, "venueName" | "venueAddress">) {
  return { organizer_name: null, venue_name: order.venueName, venue_address: order.venueAddress };
}

export function toBuyerOrderListItem(order: ApiOrderSummary): BuyerOrderListItemDto {
  return {
    id: order.orderId,
    status: order.status,
    // Not sent by the order list: the refund state of the order is unknown here.
    refund_status: "NONE",
    currency: currencyOf(order.currency),
    created_at: order.createdAt,
    paid_at: order.paidAt,
    expires_at: order.expiresAt,
    event: { id: order.eventId, name: order.eventName, ...eventDetailsOf(order) },
    session: { id: order.sessionId, starts_at: order.sessionStartAt },
    pricing: { payable_amount: order.payableAmount },
  };
}

function toBuyerOrderItem(item: ApiOrderItem): BuyerOrderItemDto {
  const name: LocalizedTextDto = { vi: item.ticketTypeName, en: item.ticketTypeName };
  return {
    id: item.orderItemId,
    ticket_id: item.ticketId,
    ticket_class_name: name,
    seat_label: item.seatLabel,
    // The service lists one item per ticket.
    quantity: 1,
    list_price: item.listPrice,
    sale_price: item.salePrice,
    discount_allocated: item.discountAllocated,
    paid_price: item.paidPrice,
    status: item.status,
    ticket_status: item.ticketStatus,
    ticket_refund_status: null,
  };
}

export function toBuyerOrder(order: ApiOrder): BuyerOrderDto {
  return {
    id: order.orderId,
    status: order.status,
    refund_status: "NONE",
    currency: currencyOf(order.currency),
    created_at: order.createdAt,
    paid_at: order.paidAt,
    expires_at: order.expiresAt,
    event: { id: order.eventId, name: order.eventName, ...eventDetailsOf(order) },
    session: { id: order.sessionId, starts_at: order.sessionStartAt },
    pricing: {
      subtotal_amount: order.subtotalAmount,
      discount_amount: order.discountAmount,
      payable_amount: order.payableAmount,
      voucher: order.voucherCode ? { code: order.voucherCode } : null,
    },
    items: order.items.map(toBuyerOrderItem),
    recipient: {
      full_name: order.recipient.fullName,
      email: order.recipient.email,
      phone: order.recipient.phone,
    },
    payment: order.payment && {
      provider_trans_id: order.payment.providerTransId,
      // Payment may not name the method (a code it no longer lists): fall back to the code.
      method_name: order.payment.methodName ?? order.payment.methodCode,
      pay_url: order.payment.status === "PENDING" ? order.payment.payUrl : null,
      expires_at: order.payment.status === "PENDING" ? order.payment.expiresAt : null,
    },
    // Refunds and the resend-email rule are not part of the order read yet.
    refunds: [],
    can_resend_tickets: false,
  };
}
