package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.dto.response.AdminOrganizerApplicationSummaryResponse.Reviewer;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.model.enums.ChangeRequestStatus;
import com.tickeasy.identity.model.enums.OrganizationChangeType;
import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.model.enums.OrganizationType;
import com.tickeasy.identity.model.enums.OrganizerApplicationRejectionReason;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Full legal change request for the review page: the data in effect next to the proposal.
 *
 * @param current legal and payout data in effect; it stays in effect until an approval
 * @param proposed the same data after an approval; fields the request leaves out keep their value
 * @param documentTypes document ids to pass to {@code POST /api/v1/admin/document-views}
 * @param reason the representative's explanation of the change
 * @param note note of the latest supplement request or rejection
 */
public record AdminOrganizationChangeRequestDetailResponse(
    UUID id,
    ChangeRequestStatus status,
    OrganizationChangeType changeType,
    List<String> changedFields,
    Organization organization,
    Requester requester,
    OrganizationLegalSnapshotResponse current,
    OrganizationLegalSnapshotResponse proposed,
    String reason,
    List<String> documentTypes,
    Instant submittedAt,
    Instant slaDueAt,
    boolean overdue,
    Reviewer assignee,
    Instant claimedAt,
    List<String> supplementFields,
    Instant supplementDeadlineAt,
    String note,
    OrganizerApplicationRejectionReason rejectionReason,
    Reviewer lastReviewer,
    Instant reviewedAt,
    Instant createdAt,
    Instant updatedAt) {

  public record Organization(
      UUID id,
      String displayName,
      OrganizationType orgType,
      OrganizationStatus status,
      String contactEmail) {}

  /**
   * @param representative whether the requester is still the organization's active representative;
   *     approval is refused otherwise
   */
  public record Requester(
      UUID accountId,
      String email,
      String fullName,
      String displayName,
      String phone,
      AccountStatus status,
      boolean representative) {}
}
