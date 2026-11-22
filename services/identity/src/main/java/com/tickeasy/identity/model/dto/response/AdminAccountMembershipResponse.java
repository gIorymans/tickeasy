package com.tickeasy.identity.model.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.tickeasy.identity.model.enums.OrganizationStatus;
import java.time.Instant;
import java.util.UUID;

/**
 * The active membership of an account in its one organization.
 *
 * @param active false while the account is not ACTIVE: a locked account loses its membership rights
 */
public record AdminAccountMembershipResponse(
    UUID organizationId,
    String organizationName,
    OrganizationStatus organizationStatus,
    String role,
    @JsonProperty("isRepresentative") boolean representative,
    Instant joinedAt,
    @JsonProperty("isActive") boolean active) {}
