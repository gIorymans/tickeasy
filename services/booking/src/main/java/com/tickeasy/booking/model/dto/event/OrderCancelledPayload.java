package com.tickeasy.booking.model.dto.event;

import com.tickeasy.common.enums.SeatType;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Payload of {@code ORDER_CANCELLED} v1 (event-contracts/schemas/order/order-cancelled.v1) for an
 * unpaid order: nothing was refunded, so the cancellation and refund fields stay null or 0.
 *
 * @param cancellationReasonType {@code PAYMENT_FAILED} or {@code PAYMENT_EXPIRED}
 */
public record OrderCancelledPayload(
    UUID orderId,
    UUID catalogEventId,
    UUID orgId,
    UUID sessionId,
    UUID buyerAccountId,
    String orderStatus,
    String cancellationReasonType,
    boolean wasPaid,
    UUID voucherId,
    UUID paymentTransactionId,
    UUID orderCancellationId,
    UUID refundId,
    long payableAmount,
    long refundedAmount,
    Long totalRefundedAmount,
    long retainedAmount,
    String feeConfigVersion,
    String currency,
    Instant cancelledAt,
    List<Item> items) {

  public record Item(UUID orderItemId, UUID ticketTypeId, SeatType seatType, String seatId) {}
}
