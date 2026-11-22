package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Suspends an organization.
 *
 * @param reason why the organization is suspended, kept in the history and sent to its managers
 */
public record SuspendOrganizationRequest(
    @NotBlank(message = "ADMIN_ORG_REASON_INVALID")
        @Size(max = 2000, message = "ADMIN_ORG_REASON_INVALID")
        String reason) {}
