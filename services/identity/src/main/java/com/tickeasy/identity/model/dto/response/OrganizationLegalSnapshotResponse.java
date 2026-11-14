package com.tickeasy.identity.model.dto.response;

/**
 * Legal and payout data of an organization, either in effect or proposed by a change request. The
 * tax code never changes; ID card and bank account numbers are masked.
 */
public record OrganizationLegalSnapshotResponse(
    String legalName,
    String taxCode,
    String address,
    String cityCode,
    String legalRepresentativeName,
    String idCardNumber,
    String bankCode,
    String bankName,
    String bankAccountNo,
    String bankAccountHolder) {}
