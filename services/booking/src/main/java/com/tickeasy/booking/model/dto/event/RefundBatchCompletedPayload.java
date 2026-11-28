package com.tickeasy.booking.model.dto.event;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record RefundBatchCompletedPayload(
    UUID refundBatchId,
    UUID refundRequestId,
    UUID catalogEventId,
    UUID orgId,
    List<UUID> sessionIds,
    String reasonType,
    int totalItems,
    int succeededItems,
    long totalTargetRefundAmount,
    long totalAdditionalRefundAmount,
    String currency,
    Instant completedAt) {}
