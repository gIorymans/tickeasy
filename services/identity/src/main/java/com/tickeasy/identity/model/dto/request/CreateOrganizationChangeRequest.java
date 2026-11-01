package com.tickeasy.identity.model.dto.request;

import java.util.List;

/** Payload to submit a legal profile or settlement bank change request. */
public record CreateOrganizationChangeRequest(
    String verificationToken,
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
    String bankAccountHolder,
    List<String> supportingDocumentKeys,
    String reason) {}
