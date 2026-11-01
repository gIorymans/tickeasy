package com.tickeasy.identity.model.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.tickeasy.identity.model.enums.MembershipStatus;
import java.time.Instant;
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
    Instant leftAt) {}
