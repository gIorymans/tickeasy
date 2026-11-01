package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.Size;

/** Payload to submit an organization closure request. */
public record CreateOrganizationClosureRequest(
    @Size(max = 1000, message = "VALIDATION_ERROR") String reason) {}
