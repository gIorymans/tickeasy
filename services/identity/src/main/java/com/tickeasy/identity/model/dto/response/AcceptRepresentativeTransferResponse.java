package com.tickeasy.identity.model.dto.response;

import java.util.UUID;

/** Response returned when a representative transfer has been accepted and completed. */
public record AcceptRepresentativeTransferResponse(
    String transferId, String status, UUID newRepresentativeAccountId) {}
