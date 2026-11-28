package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.dto.response.AdminOrganizerApplicationSummaryResponse.Reviewer;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.model.enums.OrganizationType;
import com.tickeasy.identity.model.enums.OrganizerApplicationRejectionReason;
import com.tickeasy.identity.model.enums.VerificationStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * A submitted organizer application as seen by platform staff. The national id and bank account
 * numbers are shown in full to platform staff, and documents are listed by type only: their content
 * is opened through {@code POST /api/v1/admin/document-views}, which audits every opening.
 *
 * @param logoUrl short-lived link to the public logo, null when none was uploaded
 * @param documentTypes uploaded documents: ID_CARD_FRONT, ID_CARD_BACK, BUSINESS_LICENSE
 * @param verificationNote note of the latest supplement request or rejection
 */
public record AdminOrganizerApplicationDetailResponse(
    UUID id,
    VerificationStatus status,
    OrganizationStatus organizationStatus,
    OrganizationType orgType,
    String displayName,
    String description,
    String logoUrl,
    String legalName,
    String taxCode,
    String address,
    String cityCode,
    String legalRepresentativeName,
    String idCardNumber,
    String bankCode,
    String bankName,
    String bankAccountNo,
    String bankAccountHolder,
    String contactEmail,
    String contactPhone,
    List<String> documentTypes,
    String contractVersion,
    Instant contractAcceptedAt,
    Applicant applicant,
    Instant submittedAt,
    Instant slaDueAt,
    boolean overdue,
    Reviewer assignee,
    Instant claimedAt,
    List<String> supplementFields,
    Instant supplementDeadlineAt,
    String verificationNote,
    OrganizerApplicationRejectionReason rejectionReason,
    Reviewer lastReviewer,
    Instant lastReviewedAt,
    Instant createdAt,
    Instant updatedAt) {

  /** Account that submitted the application and will become its representative. */
  public record Applicant(
      UUID accountId,
      String email,
      String fullName,
      String displayName,
      String phone,
      AccountStatus status) {}
}
