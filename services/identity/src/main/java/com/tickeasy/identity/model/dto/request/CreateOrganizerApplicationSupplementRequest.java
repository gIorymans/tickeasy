package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * Asks the applicant to fix the listed fields; every other field stays locked.
 *
 * @param fields application field names, as in {@code
 *     OrganizerApplicationChangePolicy.SUPPLEMENTABLE_FIELDS}
 * @param note what is wrong and how to fix it, sent to the applicant
 */
public record CreateOrganizerApplicationSupplementRequest(
    @NotNull(message = "ADMIN_ORG_APP_SUPPLEMENT_FIELDS_INVALID")
        @Size(min = 1, max = 20, message = "ADMIN_ORG_APP_SUPPLEMENT_FIELDS_INVALID")
        List<@NotBlank(message = "ADMIN_ORG_APP_SUPPLEMENT_FIELDS_INVALID") String> fields,
    @NotBlank(message = "ADMIN_ORG_APP_NOTE_INVALID")
        @Size(max = 2000, message = "ADMIN_ORG_APP_NOTE_INVALID")
        String note) {}
