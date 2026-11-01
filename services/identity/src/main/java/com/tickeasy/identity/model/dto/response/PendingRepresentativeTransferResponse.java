package com.tickeasy.identity.model.dto.response;

import java.time.Instant;
import java.util.UUID;

/** Pending representative transfer visible only to its sender or recipient. */
public record PendingRepresentativeTransferResponse(
    String transferId,
    UUID organizationId,
    String organizationName,
    UUID fromAccountId,
    UUID fromMembershipId,
    String fromDisplayName,
    String fromEmail,
    UUID toAccountId,
    UUID toMembershipId,
    String toDisplayName,
    String toEmail,
    String status,
    boolean includesLegalChange,
    Instant createdAt,
    long expiresInSeconds) {}
