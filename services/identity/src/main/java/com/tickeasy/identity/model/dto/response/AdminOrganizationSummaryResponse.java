package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.model.enums.OrganizationType;
import java.time.Instant;
import java.util.UUID;

/**
 * One row of the admin organization list.
 *
 * @param taxCode required for BUSINESS, may be null for INDIVIDUAL
 * @param representative null only when the organization has no active representative
 * @param feeRateBp own platform fee in basis points; null means the platform default applies
 */
public record AdminOrganizationSummaryResponse(
    UUID id,
    String legalName,
    String displayName,
    String taxCode,
    OrganizationType orgType,
    AdminOrganizationPersonResponse representative,
    Integer feeRateBp,
    OrganizationStatus status,
    Instant createdAt) {}
