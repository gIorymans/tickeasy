package com.tickeasy.catalog.event.payload;

import com.tickeasy.catalog.model.entity.RefundRequest;
import com.tickeasy.common.enums.OrganizerRefundReasonType;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * REFUND_REQUEST_SUBMITTED: an organizer refund request waits for admin approval and the sales of
 * {@code pausedSessionIds} are paused. Settlement fields describe the Analytics hold; they are null
 * when the event had no settlement yet.
 */
public record RefundRequestSubmittedPayload(
    UUID refundRequestId,
    UUID orgId,
    UUID catalogEventId,
    RefundRequest.Scope scope,
    List<String> sessionIds,
    List<String> pausedSessionIds,
    OrganizerRefundReasonType reasonType,
    UUID submittedBy,
    Instant submittedAt,
    boolean settlementExists,
    String settlementId,
    String holdId,
    boolean approvalRevoked) {}
