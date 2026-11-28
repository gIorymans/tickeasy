package com.tickeasy.booking.model.dto.cancellation;

import com.tickeasy.booking.model.entity.Order;
import com.tickeasy.booking.model.entity.OrderCancellation;
import java.time.Instant;
import java.util.UUID;

public record OrderCancellationResponse(
    UUID id,
    UUID orderId,
    OrderCancellation.Status status,
    Order.Status orderStatus,
    Order.RefundStatus refundStatus,
    String reason,
    Integer appliedMinHoursBeforeSession,
    int refundRateBp,
    long refundBaseAmount,
    long refundAmount,
    long retainedAmount,
    UUID paymentRefundId,
    String failureCode,
    Instant requestedAt,
    Instant completedAt,
    Instant updatedAt) {}
