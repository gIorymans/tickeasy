package com.tickeasy.booking.model.dto.refund;

import com.tickeasy.booking.model.entity.RefundBatchItem;
import java.time.Instant;
import java.util.UUID;

public record RefundBatchItemResponse(
    UUID itemId,
    UUID refundBatchId,
    UUID refundRequestId,
    UUID orderId,
    UUID sessionId,
    String reasonType,
    RefundBatchItem.Status status,
    long targetRefundAmount,
    long previousRefundedAmount,
    long refundAmount,
    String currency,
    String idempotencyKey,
    UUID paymentRefundId,
    int paymentAttemptCount,
    int manualRetryCount,
    Instant nextRetryAt,
    Instant processingStartedAt,
    Instant succeededAt,
    Instant failedAt,
    String lastErrorCode,
    String lastErrorMessage,
    String actionRequiredReason,
    Instant updatedAt) {}
