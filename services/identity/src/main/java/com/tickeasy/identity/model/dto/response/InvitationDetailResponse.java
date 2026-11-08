package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.enums.OrganizationInvitationStatus;
import java.time.Instant;
import java.util.UUID;

/** Invitation as seen by the token holder, readable before sign-in. */
public record InvitationDetailResponse(
    UUID invitationId,
    UUID organizationId,
    String organizationName,
    String email,
    String roleCode,
    String invitedByName,
    OrganizationInvitationStatus status,
    Instant expiresAt,
    Instant respondedAt) {}
