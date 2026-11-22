package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.model.enums.OrganizationType;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Full organization record for the admin detail page and the result of every admin action on it.
 * Events, settlements and debts belong to other services and are not part of this response.
 *
 * @param logoUrl short-lived download URL of the logo; null when there is no logo
 * @param payoutAccount null when the organization has no bank account on file
 * @param feeRateBp own platform fee in basis points; null means the platform default applies
 * @param suspension the suspension in force; null unless the status is SUSPENDED
 * @param suspensions every suspension, newest first, with the progress of its saga
 * @param contentRemovals every takedown of display content, newest first
 */
public record AdminOrganizationDetailResponse(
    UUID id,
    OrganizationStatus status,
    OrganizationType orgType,
    String legalName,
    String displayName,
    String taxCode,
    String address,
    String cityCode,
    String legalRepresentativeName,
    String contactEmail,
    String contactPhone,
    String logoUrl,
    String description,
    AdminOrganizationPayoutAccountResponse payoutAccount,
    AdminOrganizationPersonResponse representative,
    List<AdminOrganizationMemberResponse> members,
    Integer feeRateBp,
    String feeRateNote,
    Instant feeRateUpdatedAt,
    AdminOrganizationPersonResponse feeRateUpdatedBy,
    AdminOrganizationSuspensionResponse suspension,
    List<AdminOrganizationSuspensionResponse> suspensions,
    List<AdminOrganizationContentRemovalResponse> contentRemovals,
    Instant verifiedAt,
    Instant createdAt,
    Instant updatedAt) {}
