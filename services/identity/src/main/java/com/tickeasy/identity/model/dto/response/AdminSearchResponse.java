package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.model.enums.ChangeRequestStatus;
import com.tickeasy.identity.model.enums.ChangeRequestType;
import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.model.enums.OrganizationType;
import com.tickeasy.identity.model.enums.VerificationStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Quick search results grouped by type, each group holding at most {@code limit} items. */
public record AdminSearchResponse(
    List<User> users,
    List<Organization> organizations,
    List<OrganizationChangeRequest> organizationChangeRequests) {

  public record User(
      UUID id, String email, String displayName, String fullName, AccountStatus status) {}

  /** A submitted organizer application or an organization; both share the same id. */
  public record Organization(
      UUID id,
      String legalName,
      String displayName,
      String taxCode,
      OrganizationType orgType,
      VerificationStatus verificationStatus,
      OrganizationStatus status,
      Instant submittedAt) {}

  public record OrganizationChangeRequest(
      UUID id,
      UUID organizationId,
      String organizationName,
      ChangeRequestType requestType,
      ChangeRequestStatus status,
      Instant createdAt) {}
}
