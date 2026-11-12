package com.tickeasy.identity.service;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.identity.model.dto.request.OrganizerApplicationRequest;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.enums.OrganizerDocumentType;
import com.tickeasy.identity.model.enums.VerificationStatus;
import com.tickeasy.identity.security.AesGcmEncryptionService;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Enforces the field-level edit lock attached to NEED_INFO applications. */
@Component
@RequiredArgsConstructor
public class OrganizerApplicationChangePolicy {

  /**
   * Field names a reviewer may list in a supplement request. They are the names this policy checks
   * on update and on document upload, so a requested field is always editable by the applicant.
   */
  public static final Set<String> SUPPLEMENTABLE_FIELDS =
      Set.of(
          "displayName",
          "orgType",
          "description",
          "legalName",
          "taxCode",
          "address",
          "cityCode",
          "legalRepresentativeName",
          "idCardNumber",
          "bankCode",
          "bankName",
          "bankAccountNo",
          "bankAccountHolder",
          "contactEmail",
          "contactPhone",
          "idCardFrontKey",
          "idCardBackKey",
          "businessLicenseKey",
          "logoKey");

  private final AesGcmEncryptionService encryptionService;

  /** Rejects actual changes outside the fields requested by the reviewing administrator. */
  public void validateUpdate(Organization organization, OrganizerApplicationRequest request) {
    if (organization.getVerificationStatus() != VerificationStatus.NEED_INFO) {
      return;
    }

    if (organization.getSupplementFields() == null
        || organization.getSupplementFields().isEmpty()) {
      return;
    }

    Set<String> allowedFields = allowedFields(organization.getSupplementFields());
    ensureAllowed(
        request.getDisplayName(), organization.getDisplayName(), "displayName", allowedFields);
    ensureAllowed(request.getOrgType(), organization.getOrgType(), "orgType", allowedFields);
    ensureAllowed(
        request.getDescription(), organization.getDescription(), "description", allowedFields);
    ensureAllowed(request.getLegalName(), organization.getLegalName(), "legalName", allowedFields);
    ensureAllowed(request.getTaxCode(), organization.getTaxCode(), "taxCode", allowedFields);
    ensureAllowed(request.getAddress(), organization.getAddress(), "address", allowedFields);
    ensureAllowed(request.getCityCode(), organization.getCityCode(), "cityCode", allowedFields);
    ensureAllowed(
        request.getLegalRepresentativeName(),
        organization.getLegalRepresentativeName(),
        "legalRepresentativeName",
        allowedFields);
    ensureAllowed(
        request.getIdCardNumber(),
        decrypt(organization.getIdCardNumberEnc()),
        "idCardNumber",
        allowedFields);
    ensureAllowed(request.getBankCode(), organization.getBankCode(), "bankCode", allowedFields);
    ensureAllowed(request.getBankName(), organization.getBankName(), "bankName", allowedFields);
    ensureAllowed(
        request.getBankAccountNo(),
        decrypt(organization.getBankAccountNoEnc()),
        "bankAccountNo",
        allowedFields);
    ensureAllowed(
        request.getBankAccountHolder(),
        organization.getBankAccountHolder(),
        "bankAccountHolder",
        allowedFields);
    ensureAllowed(
        request.getContactEmail(), organization.getContactEmail(), "contactEmail", allowedFields);
    ensureAllowed(
        request.getContactPhone(), organization.getContactPhone(), "contactPhone", allowedFields);
  }

  /** Rejects replacement documents that were not requested for a NEED_INFO application. */
  public void validateDocument(Organization organization, OrganizerDocumentType documentType) {
    if (organization.getVerificationStatus() != VerificationStatus.NEED_INFO) {
      return;
    }
    if (organization.getSupplementFields() == null
        || organization.getSupplementFields().isEmpty()) {
      return;
    }
    String fieldName =
        switch (documentType) {
          case ID_CARD_FRONT -> "idCardFrontKey";
          case ID_CARD_BACK -> "idCardBackKey";
          case BUSINESS_LICENSE -> "businessLicenseKey";
          case LOGO -> "logoKey";
        };
    if (!allowedFields(organization.getSupplementFields()).contains(fieldName)) {
      throw new BusinessException(ErrorCode.ORG_APP_FIELD_LOCKED);
    }
  }

  private Set<String> allowedFields(List<String> supplementFields) {
    if (supplementFields == null || supplementFields.isEmpty()) {
      return Collections.emptySet();
    }
    return new HashSet<>(supplementFields);
  }

  private String decrypt(String encryptedValue) {
    return encryptedValue == null ? null : encryptionService.decrypt(encryptedValue);
  }

  private void ensureAllowed(
      Object requestedValue, Object currentValue, String fieldName, Set<String> allowedFields) {
    if (requestedValue != null
        && !Objects.equals(requestedValue, currentValue)
        && !allowedFields.contains(fieldName)) {
      throw new BusinessException(ErrorCode.ORG_APP_FIELD_LOCKED);
    }
  }
}
