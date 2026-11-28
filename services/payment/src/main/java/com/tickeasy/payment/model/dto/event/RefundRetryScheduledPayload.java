package com.tickeasy.payment.model.dto.event;

import java.time.Instant;
import java.util.UUID;

public record RefundRetryScheduledPayload(
    UUID refundId,
    UUID paymentTransactionId,
    UUID orderId,
    UUID orderCancellationId,
    UUID refundRequestId,
    UUID refundBatchId,
    String sourceType,
    int attemptCount,
    Instant nextRetryAt,
    String errorCode,
    String errorMessage) {}
