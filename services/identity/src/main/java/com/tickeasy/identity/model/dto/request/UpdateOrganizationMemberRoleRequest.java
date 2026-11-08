package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/** New organization role for an existing member. */
public record UpdateOrganizationMemberRoleRequest(
    @NotBlank(message = "ORG_ROLE_CODE_INVALID")
        @Pattern(
            regexp = "ORG_MANAGER|EVENT_MANAGER|CHECKIN_STAFF",
            message = "ORG_ROLE_CODE_INVALID")
        String roleCode) {}
