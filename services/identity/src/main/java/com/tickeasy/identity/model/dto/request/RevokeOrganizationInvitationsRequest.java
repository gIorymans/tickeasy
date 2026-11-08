package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

/** Revokes several invitations of the current organization in one all-or-nothing operation. */
public record RevokeOrganizationInvitationsRequest(
    @NotEmpty(message = "ORG_INVITATION_IDS_INVALID")
        @Size(max = 100, message = "ORG_INVITATION_IDS_INVALID")
        List<@NotNull(message = "ORG_INVITATION_IDS_INVALID") UUID> invitationIds) {}
