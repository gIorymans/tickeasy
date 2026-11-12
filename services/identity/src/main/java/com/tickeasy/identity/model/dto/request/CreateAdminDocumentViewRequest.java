package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;

/** Asks for short-lived URLs to every document of one submitted record. */
public record CreateAdminDocumentViewRequest(
    @NotBlank(message = "ADMIN_DOCUMENT_RECORD_TYPE_INVALID")
        @Pattern(
            regexp = "ORGANIZER_APPLICATION|ORGANIZATION_CHANGE_REQUEST",
            message = "ADMIN_DOCUMENT_RECORD_TYPE_INVALID")
        String recordType,
    @NotNull(message = "ADMIN_DOCUMENT_RECORD_ID_INVALID") UUID recordId) {}
