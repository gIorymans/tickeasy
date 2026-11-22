package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.enums.OrganizationDisplayField;
import java.time.Instant;
import java.util.UUID;

/** Display content taken down by staff, kept so the takedown can be traced. */
public record AdminOrganizationContentRemovalResponse(
    UUID id,
    OrganizationDisplayField field,
    String reason,
    Instant removedAt,
    AdminOrganizationPersonResponse actor) {}
