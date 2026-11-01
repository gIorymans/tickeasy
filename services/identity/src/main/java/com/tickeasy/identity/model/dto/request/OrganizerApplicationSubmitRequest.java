package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Electronic organizer contract acceptance submitted with a completed application. */
public record OrganizerApplicationSubmitRequest(
    @NotBlank(message = "ORG_APP_INCOMPLETE") @Size(max = 50, message = "VALIDATION_ERROR")
        String contractVersion,
    @AssertTrue(message = "ORG_APP_INCOMPLETE") boolean contractAccepted) {}
