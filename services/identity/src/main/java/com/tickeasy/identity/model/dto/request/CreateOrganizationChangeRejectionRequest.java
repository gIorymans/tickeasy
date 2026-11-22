package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Rejects a legal change request for a defect that a supplement cannot fix; the current legal data
 * stays in effect.
 *
 * @param reason a {@link com.tickeasy.identity.model.enums.OrganizerApplicationRejectionReason}
 * @param note details sent to the representative
 */
public record CreateOrganizationChangeRejectionRequest(
    @NotBlank(message = "ADMIN_ORG_CHANGE_REJECTION_REASON_INVALID")
        @Pattern(
            regexp = "TAX_CODE_INVALID|FORGED_DOCUMENT|RISK_CRITERIA|IMPERSONATION|OTHER",
            message = "ADMIN_ORG_CHANGE_REJECTION_REASON_INVALID")
        String reason,
    @NotBlank(message = "ADMIN_ORG_CHANGE_NOTE_INVALID")
        @Size(max = 2000, message = "ADMIN_ORG_CHANGE_NOTE_INVALID")
        String note) {}
