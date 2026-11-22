package com.tickeasy.identity.model.dto.response;

import java.time.Instant;
import java.util.UUID;

/** A member assigned to one event. */
public record EventStaffResponse(
    UUID membershipId,
    UUID accountId,
    UUID eventId,
    String fullName,
    String email,
    String avatarUrl,
    String roleCode,
    Instant assignedAt,
    /** Account that made the assignment; null for assignments made by the system. */
    UUID assignedBy) {}
