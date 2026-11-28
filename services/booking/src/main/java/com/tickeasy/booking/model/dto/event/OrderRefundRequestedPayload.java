package com.tickeasy.booking.model.dto.event;

import java.time.Instant;
import java.util.UUID;

public record OrderRefundRequestedPayload(
    UUID orderId,
    UUID catalogEventId,
    UUID orgId,
    UUID sessionId,
    UUID buyerAccountId,
    UUID paymentTransactionId,
    UUID orderCancellationId,
    UUID refundRequestId,
    UUID refundBatchId,
    String sourceType,
    String reasonType,
    long refundAmount,
    String currency,
    String idempotencyKey,
    String feeConfigVersion,
    Instant requestedAt) {}
