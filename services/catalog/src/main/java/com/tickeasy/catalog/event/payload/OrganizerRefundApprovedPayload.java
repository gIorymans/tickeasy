package com.tickeasy.catalog.event.payload;

import com.tickeasy.common.enums.OrganizerRefundReasonType;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * ORGANIZER_REFUND_APPROVED: starts the refund saga. Booking prepares the refund batch, Ticketing
 * voids unused tickets when {@code reasonType} cancels sessions, Analytics keeps the hold. Every
 * buyer is refunded 100% of what was paid; consumers must not depend on the order of delivery.
 */
public record OrganizerRefundApprovedPayload(
    UUID refundRequestId,
    UUID orgId,
    UUID catalogEventId,
    List<String> sessionIds,
    OrganizerRefundReasonType reasonType,
    String announcementText,
    UUID approvedBy,
    Instant approvedAt,
    String feeConfigVersion,
    String currency) {}
