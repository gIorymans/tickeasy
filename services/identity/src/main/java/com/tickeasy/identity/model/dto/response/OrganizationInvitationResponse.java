package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.enums.OrganizationInvitationStatus;
import java.time.Instant;
import java.util.UUID;

/** Invitation as seen by organization managers; never carries the invitation token. */
public record OrganizationInvitationResponse(
    UUID id,
    String email,
    String roleCode,
    OrganizationInvitationStatus status,
    UUID invitedByAccountId,
    String invitedByName,
    Instant expiresAt,
    Instant lastSentAt,
    int sendCount,
    Instant respondedAt,
    Instant revokedAt,
    Instant createdAt) {}
