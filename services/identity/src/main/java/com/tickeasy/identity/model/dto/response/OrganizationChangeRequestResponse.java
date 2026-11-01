package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.enums.ChangeRequestStatus;
import com.tickeasy.identity.model.enums.ChangeRequestType;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

/** Representation of an organization change request. */
public record OrganizationChangeRequestResponse(
    UUID id,
    UUID requestId,
    UUID organizationId,
    UUID requestedBy,
    ChangeRequestType requestType,
    ChangeRequestStatus status,
    Map<String, Object> payload,
    String note,
    UUID claimedBy,
    Instant claimedAt,
    UUID reviewedBy,
    Instant reviewedAt,
    Instant createdAt,
    Instant updatedAt) {

  public OrganizationChangeRequestResponse(
      UUID id,
      UUID organizationId,
      UUID requestedBy,
      ChangeRequestType requestType,
      ChangeRequestStatus status,
      Map<String, Object> payload,
      String note,
      UUID claimedBy,
      Instant claimedAt,
      UUID reviewedBy,
      Instant reviewedAt,
      Instant createdAt,
      Instant updatedAt) {
    this(
        id,
        id,
        organizationId,
        requestedBy,
        requestType,
        status,
        payload,
        note,
        claimedBy,
        claimedAt,
        reviewedBy,
        reviewedAt,
        createdAt,
        updatedAt);
  }
}
