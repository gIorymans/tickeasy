package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Invites an email address to the current organization with a preselected role. */
public record CreateOrganizationInvitationRequest(
    @NotBlank(message = "ORG_INVITATION_EMAIL_INVALID")
        @Email(message = "ORG_INVITATION_EMAIL_INVALID")
        @Size(max = 255, message = "ORG_INVITATION_EMAIL_INVALID")
        String email,
    @NotBlank(message = "ORG_ROLE_CODE_INVALID")
        @Pattern(
            regexp = "ORG_MANAGER|EVENT_MANAGER|CHECKIN_STAFF",
            message = "ORG_ROLE_CODE_INVALID")
        String roleCode) {}
