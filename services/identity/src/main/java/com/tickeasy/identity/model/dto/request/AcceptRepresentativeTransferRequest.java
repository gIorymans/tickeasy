package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;

/** Request to accept the representative role for an organization. */
public record AcceptRepresentativeTransferRequest(
    @NotBlank(message = "VALIDATION_ERROR") String otp,
    @NotBlank(message = "VALIDATION_ERROR") String contractVersion,
    @AssertTrue(message = "VALIDATION_ERROR") boolean contractAccepted) {}
