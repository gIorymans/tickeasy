package com.tickeasy.booking.model.dto.event;

import java.time.Instant;
import java.util.UUID;

public record RefundBatchRetryStartedPayload(
    UUID refundBatchId,
    UUID refundRequestId,
    UUID refundBatchItemId,
    UUID orderId,
    UUID catalogEventId,
    UUID orgId,
    int manualRetryCount,
    UUID retriedBy,
    Instant retriedAt) {}
