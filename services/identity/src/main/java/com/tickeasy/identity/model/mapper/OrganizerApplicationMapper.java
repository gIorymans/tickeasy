package com.tickeasy.identity.model.mapper;

import com.tickeasy.identity.model.dto.request.OrganizerApplicationRequest;
import com.tickeasy.identity.model.dto.response.OrganizerApplicationResponse;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.enums.OrganizerDocumentType;
import java.util.UUID;
import org.mapstruct.BeanMapping;
import org.mapstruct.Builder;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingTarget;
import org.mapstruct.NullValuePropertyMappingStrategy;

@Mapper(
    componentModel = "spring",
    builder = @Builder(disableBuilder = true),
    uses = OrganizerSensitiveDataMapper.class)
public interface OrganizerApplicationMapper {

  @Mapping(target = "id", ignore = true)
  @Mapping(target = "ownerAccountId", source = "ownerAccountId")
  @Mapping(
      target = "idCardNumberEnc",
      source = "request.idCardNumber",
      qualifiedByName = "encryptSensitiveValue")
  @Mapping(
      target = "bankAccountNoEnc",
      source = "request.bankAccountNo",
      qualifiedByName = "encryptSensitiveValue")
  @Mapping(target = "logoKey", ignore = true)
  @Mapping(target = "idCardFrontKey", ignore = true)
  @Mapping(target = "idCardBackKey", ignore = true)
  @Mapping(target = "businessLicenseKey", ignore = true)
  @Mapping(target = "platformFeeRateBp", ignore = true)
  @Mapping(target = "platformFeeNote", ignore = true)
  @Mapping(target = "platformFeeUpdatedBy", ignore = true)
  @Mapping(target = "platformFeeUpdatedAt", ignore = true)
  @Mapping(target = "contractVersion", ignore = true)
  @Mapping(target = "contractAcceptedAt", ignore = true)
  @Mapping(target = "verificationStatus", constant = "DRAFT")
  @Mapping(target = "verificationNote", ignore = true)
  @Mapping(target = "rejectionReason", ignore = true)
  @Mapping(target = "supplementFields", ignore = true)
  @Mapping(target = "supplementDeadlineAt", ignore = true)
  @Mapping(target = "supplementRemindedAt", ignore = true)
  @Mapping(target = "submittedAt", ignore = true)
  @Mapping(target = "claimedBy", ignore = true)
  @Mapping(target = "claimedAt", ignore = true)
  @Mapping(target = "verifiedBy", ignore = true)
  @Mapping(target = "verifiedAt", ignore = true)
  @Mapping(target = "status", constant = "INACTIVE")
  @Mapping(target = "version", ignore = true)
  @Mapping(target = "createdAt", ignore = true)
  @Mapping(target = "updatedAt", ignore = true)
  Organization toEntity(OrganizerApplicationRequest request, UUID ownerAccountId);

  @BeanMapping(nullValuePropertyMappingStrategy = NullValuePropertyMappingStrategy.IGNORE)
  @Mapping(target = "id", ignore = true)
  @Mapping(target = "ownerAccountId", ignore = true)
  @Mapping(
      target = "idCardNumberEnc",
      source = "idCardNumber",
      qualifiedByName = "encryptSensitiveValue")
  @Mapping(
      target = "bankAccountNoEnc",
      source = "bankAccountNo",
      qualifiedByName = "encryptSensitiveValue")
  @Mapping(target = "logoKey", ignore = true)
  @Mapping(target = "idCardFrontKey", ignore = true)
  @Mapping(target = "idCardBackKey", ignore = true)
  @Mapping(target = "businessLicenseKey", ignore = true)
  @Mapping(target = "platformFeeRateBp", ignore = true)
  @Mapping(target = "platformFeeNote", ignore = true)
  @Mapping(target = "platformFeeUpdatedBy", ignore = true)
  @Mapping(target = "platformFeeUpdatedAt", ignore = true)
  @Mapping(target = "contractVersion", ignore = true)
  @Mapping(target = "contractAcceptedAt", ignore = true)
  @Mapping(target = "verificationStatus", ignore = true)
  @Mapping(target = "verificationNote", ignore = true)
  @Mapping(target = "rejectionReason", ignore = true)
  @Mapping(target = "supplementFields", ignore = true)
  @Mapping(target = "supplementDeadlineAt", ignore = true)
  @Mapping(target = "supplementRemindedAt", ignore = true)
  @Mapping(target = "submittedAt", ignore = true)
  @Mapping(target = "claimedBy", ignore = true)
  @Mapping(target = "claimedAt", ignore = true)
  @Mapping(target = "verifiedBy", ignore = true)
  @Mapping(target = "verifiedAt", ignore = true)
  @Mapping(target = "status", ignore = true)
  @Mapping(target = "version", ignore = true)
  @Mapping(target = "createdAt", ignore = true)
  @Mapping(target = "updatedAt", ignore = true)
  void updateEntity(OrganizerApplicationRequest request, @MappingTarget Organization organization);

  @Mapping(
      target = "idCardNumberMasked",
      source = "idCardNumberEnc",
      qualifiedByName = "decryptAndMaskSensitiveValue")
  @Mapping(
      target = "bankAccountNoMasked",
      source = "bankAccountNoEnc",
      qualifiedByName = "decryptAndMaskSensitiveValue")
  OrganizerApplicationResponse toResponse(Organization organization);

  /** Assigns a stored document key to its application column. */
  default String assignDocument(
      OrganizerDocumentType documentType, String documentKey, Organization organization) {
    return switch (documentType) {
      case ID_CARD_FRONT -> replaceIdCardFront(documentKey, organization);
      case ID_CARD_BACK -> replaceIdCardBack(documentKey, organization);
      case BUSINESS_LICENSE -> replaceBusinessLicense(documentKey, organization);
      case LOGO -> replaceLogo(documentKey, organization);
    };
  }

  private String replaceIdCardFront(String documentKey, Organization organization) {
    String previousKey = organization.getIdCardFrontKey();
    organization.setIdCardFrontKey(documentKey);
    return previousKey;
  }

  private String replaceIdCardBack(String documentKey, Organization organization) {
    String previousKey = organization.getIdCardBackKey();
    organization.setIdCardBackKey(documentKey);
    return previousKey;
  }

  private String replaceBusinessLicense(String documentKey, Organization organization) {
    String previousKey = organization.getBusinessLicenseKey();
    organization.setBusinessLicenseKey(documentKey);
    return previousKey;
  }

  private String replaceLogo(String documentKey, Organization organization) {
    String previousKey = organization.getLogoKey();
    organization.setLogoKey(documentKey);
    return previousKey;
  }
}
