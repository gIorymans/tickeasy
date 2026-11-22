package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Takes down public display content of an organization.
 *
 * @param field {@link com.tickeasy.identity.model.enums.OrganizationDisplayField}
 * @param reason why the content violates the rules, kept in the history
 */
public record CreateOrganizationContentRemovalRequest(
    @NotBlank(message = "ADMIN_ORG_CONTENT_FIELD_INVALID")
        @Pattern(
            regexp = "DISPLAY_NAME|LOGO|DESCRIPTION",
            message = "ADMIN_ORG_CONTENT_FIELD_INVALID")
        String field,
    @NotBlank(message = "ADMIN_ORG_CONTENT_REASON_INVALID")
        @Size(max = 2000, message = "ADMIN_ORG_CONTENT_REASON_INVALID")
        String reason) {}
