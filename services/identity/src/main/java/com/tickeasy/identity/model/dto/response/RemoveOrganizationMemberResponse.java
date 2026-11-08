package com.tickeasy.identity.model.dto.response;

import java.time.Instant;
import java.util.UUID;

/** Result of removing a member from the current organization. */
public record RemoveOrganizationMemberResponse(UUID membershipId, Instant leftAt) {}
