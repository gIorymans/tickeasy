package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.enums.OrganizationInvitationStatus;
import java.time.Instant;
import java.util.UUID;

/** Membership created by accepting an invitation. */
public record InvitationAcceptanceResponse(
    UUID invitationId,
    OrganizationInvitationStatus status,
    UUID organizationId,
    String organizationName,
    UUID membershipId,
    String roleCode,
    Instant joinedAt) {}
