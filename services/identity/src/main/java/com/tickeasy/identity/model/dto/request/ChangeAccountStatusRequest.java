package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Mandatory reason of locking or unlocking an account (business rule 2.3). */
public record ChangeAccountStatusRequest(
    @NotBlank(message = "ADMIN_ACCOUNT_REASON_INVALID")
        @Size(max = 1000, message = "ADMIN_ACCOUNT_REASON_INVALID")
        String reason) {}
