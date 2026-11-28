package com.tickeasy.payment.model.dto.event;

import java.time.Instant;
import java.util.UUID;

public record RefundFailedPayload(
    UUID refundId,
    UUID paymentTransactionId,
    UUID orderId,
    UUID orderCancellationId,
    UUID refundRequestId,
    UUID refundBatchId,
    String sourceType,
    String reasonType,
    int attemptCount,
    String errorCode,
    String errorMessage,
    Instant failedAt) {}
