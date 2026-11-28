package com.tickeasy.booking.model.dto.event;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record OrganizerOrderRefundCompletedPayload(
    UUID orderId,
    UUID catalogEventId,
    UUID orgId,
    UUID sessionId,
    String orderStatus,
    String refundStatus,
    UUID orderCancellationId,
    List<UUID> refundIds,
    UUID refundRequestId,
    UUID refundBatchId,
    String reasonType,
    String sourceType,
    long targetRefundAmount,
    long previousRefundedAmount,
    long additionalRefundedAmount,
    long totalRefundedAmount,
    long gatewayPaymentFeeAmount,
    long gatewayRefundFeeTotalAmount,
    String feeConfigVersion,
    String currency,
    Instant completedAt) {}
