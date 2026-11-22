package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;

/**
 * Appoints a new representative from the current organization managers.
 *
 * @param accountId account of the active ORG_MANAGER who becomes the representative
 * @param note reference to the written confirmation received outside the system
 */
public record ReassignOrganizationRepresentativeRequest(
    @NotNull(message = "ADMIN_ORG_REPRESENTATIVE_ACCOUNT_INVALID") UUID accountId,
    @NotBlank(message = "ADMIN_ORG_REPRESENTATIVE_NOTE_INVALID")
        @Size(max = 2000, message = "ADMIN_ORG_REPRESENTATIVE_NOTE_INVALID")
        String note) {}
