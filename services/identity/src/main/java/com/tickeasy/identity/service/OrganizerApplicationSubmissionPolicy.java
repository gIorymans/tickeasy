package com.tickeasy.identity.service;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.identity.model.dto.request.OrganizerApplicationSubmitRequest;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.enums.OrganizationType;
import com.tickeasy.identity.model.enums.VerificationStatus;
import java.time.Instant;
import org.springframework.stereotype.Component;

/** Validates whether an organizer application contains everything required for submission. */
@Component
public class OrganizerApplicationSubmissionPolicy {

  /** Validates the application state and supplement deadline at the submission instant. */
  public void validateState(Organization application, Instant submittedAt) {
    requireSubmittableState(application, submittedAt);
  }

  /** Validates all required profile fields, documents, and electronic contract consent. */
  public void validateCompleteness(
      Organization application, OrganizerApplicationSubmitRequest request) {
    requireCompleteApplication(application, request);
  }

  private void requireSubmittableState(Organization application, Instant submittedAt) {
    VerificationStatus status = application.getVerificationStatus();
    if (status != VerificationStatus.DRAFT && status != VerificationStatus.NEED_INFO) {
      throw new BusinessException(ErrorCode.ORG_APP_INVALID_STATE);
    }
    if (status == VerificationStatus.NEED_INFO
        && (application.getSupplementDeadlineAt() == null
            || !application.getSupplementDeadlineAt().isAfter(submittedAt))) {
      throw new BusinessException(ErrorCode.ORG_APP_INVALID_STATE);
    }
  }

  private void requireCompleteApplication(
      Organization application, OrganizerApplicationSubmitRequest request) {
    boolean missingBusinessLicense =
        application.getOrgType() == OrganizationType.BUSINESS
            && isBlank(application.getBusinessLicenseKey());
    if (isBlank(application.getDisplayName())
        || application.getOrgType() == null
        || isBlank(application.getLegalName())
        || isBlank(application.getTaxCode())
        || isBlank(application.getAddress())
        || isBlank(application.getIdCardNumberEnc())
        || isBlank(application.getIdCardFrontKey())
        || isBlank(application.getIdCardBackKey())
        || isBlank(application.getBankName())
        || isBlank(application.getBankAccountNoEnc())
        || isBlank(application.getBankAccountHolder())
        || isBlank(application.getContactEmail())
        || isBlank(application.getContactPhone())
        || missingBusinessLicense
        || isBlank(request.contractVersion())
        || !request.contractAccepted()) {
      throw new BusinessException(ErrorCode.ORG_APP_INCOMPLETE);
    }
  }

  private boolean isBlank(String value) {
    return value == null || value.isBlank();
  }
}
