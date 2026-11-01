package com.tickeasy.identity.model.dto.response;

import java.util.UUID;

/** Response returned when a representative transfer request has been initiated. */
public record RepresentativeTransferResponse(
    String transferId, UUID targetAccountId, String status, long expiresInSeconds) {}
