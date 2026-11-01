package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.enums.OrganizationType;
import java.util.UUID;

/** Legal profile and settlement bank details for the current organization. */
public record OrganizationLegalProfileResponse(
    UUID organizationId,
    OrganizationType orgType,
    String legalName,
    String taxCode,
    String address,
    String cityCode,
    String legalRepresentativeName,
    String idCardNumber,
    String idCardFrontKey,
    String idCardBackKey,
    String businessLicenseKey,
    String bankCode,
    String bankName,
    String bankAccountNo,
    String bankAccountHolder) {}
