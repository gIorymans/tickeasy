package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * Asks the representative to fix or explain the listed fields of a legal change request.
 *
 * @param fields names from {@code OrganizationLegalChangeFields.SUPPLEMENTABLE_FIELDS}
 * @param note what is wrong and how to fix it, sent to the representative
 */
public record CreateOrganizationChangeSupplementRequest(
    @NotNull(message = "ADMIN_ORG_CHANGE_SUPPLEMENT_FIELDS_INVALID")
        @Size(min = 1, max = 20, message = "ADMIN_ORG_CHANGE_SUPPLEMENT_FIELDS_INVALID")
        List<@NotBlank(message = "ADMIN_ORG_CHANGE_SUPPLEMENT_FIELDS_INVALID") String> fields,
    @NotBlank(message = "ADMIN_ORG_CHANGE_NOTE_INVALID")
        @Size(max = 2000, message = "ADMIN_ORG_CHANGE_NOTE_INVALID")
        String note) {}
