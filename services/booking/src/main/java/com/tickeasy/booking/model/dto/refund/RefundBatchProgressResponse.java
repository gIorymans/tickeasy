package com.tickeasy.booking.model.dto.refund;

import com.tickeasy.booking.model.entity.RefundBatch;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record RefundBatchProgressResponse(
    UUID refundBatchId,
    UUID refundRequestId,
    UUID eventId,
    UUID orgId,
    List<UUID> sessionIds,
    String reasonType,
    String feeConfigVersion,
    RefundBatch.Status status,
    String currency,
    int totalItems,
    int pendingItems,
    int waitingExistingRefundItems,
    int processingItems,
    int waitingProviderConfirmationItems,
    int retryScheduledItems,
    int actionRequiredItems,
    int succeededItems,
    long totalTargetRefundAmount,
    long totalAdditionalRefundAmount,
    long succeededTargetRefundAmount,
    Instant preparedAt,
    Instant startedAt,
    Instant completedAt,
    Instant createdAt,
    Instant updatedAt,
    List<RefundBatchItemResponse> items) {}
