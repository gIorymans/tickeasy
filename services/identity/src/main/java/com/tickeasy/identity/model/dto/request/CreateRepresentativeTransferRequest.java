package com.tickeasy.identity.model.dto.request;

import jakarta.validation.constraints.NotBlank;
import java.util.Map;
import java.util.UUID;

/** Request to initiate a representative transfer to another manager in the same organization. */
public record CreateRepresentativeTransferRequest(
    @NotBlank(message = "VALIDATION_ERROR") String verificationToken,
    UUID targetMemberId,
    UUID targetAccountId,
    Map<String, Object> legalChangePayload) {}
