package com.tickeasy.payment.model.dto.event;

import java.time.Instant;
import java.util.UUID;

public record RefundSucceededPayload(
    UUID refundId,
    UUID paymentTransactionId,
    UUID orderId,
    UUID orgId,
    UUID sessionId,
    UUID orderCancellationId,
    UUID refundRequestId,
    UUID refundBatchId,
    String sourceType,
    String reasonType,
    String provider,
    String providerRefundId,
    long refundAmount,
    long gatewayFeeAmount,
    String feeConfigVersion,
    String currency,
    Instant completedAt) {}
