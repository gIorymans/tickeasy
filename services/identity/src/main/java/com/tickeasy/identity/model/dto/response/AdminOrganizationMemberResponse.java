package com.tickeasy.identity.model.dto.response;

import java.time.Instant;
import java.util.UUID;

/** An active member of an organization as seen by platform staff. */
public record AdminOrganizationMemberResponse(
    UUID membershipId,
    UUID accountId,
    String name,
    String email,
    String roleCode,
    boolean representative,
    Instant joinedAt) {}
