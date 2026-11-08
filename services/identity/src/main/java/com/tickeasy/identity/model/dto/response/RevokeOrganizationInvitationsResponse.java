package com.tickeasy.identity.model.dto.response;

import java.util.List;
import java.util.UUID;

/** Invitations revoked by one bulk revocation. */
public record RevokeOrganizationInvitationsResponse(int revokedCount, List<UUID> invitationIds) {}
