package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.catalog.model.entity.Event.ApprovalStatus;
import com.tickeasy.common.enums.EventStatus;
import java.time.Instant;
import java.util.UUID;

/** Carries approval state and review audit data of an event submission. */
public record EventSubmissionResponse(
    String eventId,
    EventStatus eventStatus,
    ApprovalStatus approvalStatus,
    UUID submittedBy,
    Instant submittedAt,
    UUID assignedAdminId,
    Instant claimedAt,
    UUID reviewedBy,
    Instant reviewedAt,
    String reviewNote,
    Long revision) {}
