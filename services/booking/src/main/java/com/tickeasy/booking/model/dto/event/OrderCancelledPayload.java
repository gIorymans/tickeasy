package com.tickeasy.booking.model.dto.event;

import com.tickeasy.common.enums.SeatType;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record OrderCancelledPayload(
    UUID orderId,
    UUID catalogEventId,
    UUID orgId,
    UUID sessionId,
    UUID buyerAccountId,
    String orderStatus,
    String refundStatus,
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
    Long platformFeeAmount,
    Long gatewayPaymentFeeAmount,
    Long gatewayRefundFeeAmount,
    String feeConfigVersion,
    String currency,
    Instant cancelledAt,
    List<Item> items) {

  public record Item(UUID orderItemId, UUID ticketTypeId, SeatType seatType, String seatId) {}
}
