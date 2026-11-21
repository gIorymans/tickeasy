package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.catalog.model.entity.Event.ApprovalStatus;
import com.tickeasy.common.enums.EventStatus;
import java.time.Instant;
import java.util.UUID;

/** Summary item in admin queue for event approval reviews. */
public record AdminEventSubmissionSummaryResponse(
    String eventId,
    UUID orgId,
    String slug,
    LocalizedText name,
    EventStatus eventStatus,
    ApprovalStatus approvalStatus,
    UUID submittedBy,
    Instant submittedAt,
    UUID assignedAdminId,
    Instant claimedAt,
    Long revision) {}
