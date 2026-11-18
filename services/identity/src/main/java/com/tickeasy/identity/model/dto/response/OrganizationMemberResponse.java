package com.tickeasy.identity.model.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.tickeasy.identity.model.enums.MembershipStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Safe organization member projection used by the organization workspace. */
public record OrganizationMemberResponse(
    UUID membershipId,
    UUID accountId,
    String fullName,
    String email,
    String avatarUrl,
    String roleCode,
    @JsonProperty("isRepresentative") boolean representative,
    MembershipStatus status,
    Instant joinedAt,
    Instant leftAt,
    /** Events assigned to an EVENT_MANAGER or CHECKIN_STAFF; empty for managers (all events). */
    List<UUID> eventIds) {}
