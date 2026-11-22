package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Lifts the suspension of an organization.
 *
 * @param reason why the suspension is lifted
 */
public record ReactivateOrganizationRequest(
    @NotBlank(message = "ADMIN_ORG_REASON_INVALID")
        @Size(max = 2000, message = "ADMIN_ORG_REASON_INVALID")
        String reason) {}
