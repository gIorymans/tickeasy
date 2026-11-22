package com.tickeasy.identity.service.impl;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.storage.ObjectStorageService;
import com.tickeasy.identity.model.dto.request.CreateAdminDocumentViewRequest;
import com.tickeasy.identity.model.dto.response.AdminDocumentViewResponse;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.entity.OrganizationChangeRequest;
import com.tickeasy.identity.model.enums.AdminAuditAction;
import com.tickeasy.identity.model.enums.AdminAuditTargetType;
import com.tickeasy.identity.model.enums.VerificationStatus;
import com.tickeasy.identity.repository.OrganizationChangeRequestRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.service.AdminAuditLogService;
import com.tickeasy.identity.service.AdminDocumentViewService;
import com.tickeasy.identity.service.PlatformStaffService;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Identity cards and legal documents are visible only to platform staff and the representative
 * (account-authorization-business.md 3.1), so every opening is audited before any URL is issued.
 */
@Service
public class AdminDocumentViewServiceImpl implements AdminDocumentViewService {

  private static final String ID_CARD_FRONT = "ID_CARD_FRONT";
  private static final String ID_CARD_BACK = "ID_CARD_BACK";
  private static final String BUSINESS_LICENSE = "BUSINESS_LICENSE";
  private static final String SUPPORTING_DOCUMENT = "SUPPORTING_DOCUMENT";

  private final PlatformStaffService platformStaffService;
  private final AdminAuditLogService auditLogService;
  private final OrganizationRepository organizationRepository;
  private final OrganizationChangeRequestRepository changeRequestRepository;
  private final ObjectStorageService objectStorageService;
  private final Duration urlExpiry;

  public AdminDocumentViewServiceImpl(
      PlatformStaffService platformStaffService,
      AdminAuditLogService auditLogService,
      OrganizationRepository organizationRepository,
      OrganizationChangeRequestRepository changeRequestRepository,
      ObjectStorageService objectStorageService,
      @Value("${tickeasy.admin.document-view-url-expiry:5m}") Duration urlExpiry) {
    this.platformStaffService = platformStaffService;
    this.auditLogService = auditLogService;
    this.organizationRepository = organizationRepository;
    this.changeRequestRepository = changeRequestRepository;
    this.objectStorageService = objectStorageService;
    this.urlExpiry = urlExpiry;
  }

  /**
   * The audit entry and the URLs are produced in one transaction: if the entry cannot be committed
   * the request fails and no URL leaves the service.
   */
  @Override
  @Transactional
  public AdminDocumentViewResponse openDocuments(
      UUID staffAccountId, CreateAdminDocumentViewRequest request) {
    platformStaffService.requireActiveStaff(staffAccountId);
    AdminAuditTargetType recordType = AdminAuditTargetType.valueOf(request.recordType());
    UUID recordId = request.recordId();

    List<DocumentRef> documentRefs =
        switch (recordType) {
          case ORGANIZER_APPLICATION -> applicationDocuments(recordId);
          case ORGANIZATION_CHANGE_REQUEST -> changeRequestDocuments(recordId);
          default -> throw new BusinessException(ErrorCode.ADMIN_DOCUMENT_RECORD_TYPE_INVALID);
        };
    if (documentRefs.isEmpty()) {
      throw new BusinessException(ErrorCode.ADMIN_DOCUMENT_NOT_AVAILABLE);
    }

    List<String> documentIds = new ArrayList<>();
    for (DocumentRef documentRef : documentRefs) {
      documentIds.add(documentRef.documentId());
    }
    Map<String, Object> metadata = new LinkedHashMap<>();
    metadata.put("documentIds", documentIds);
    metadata.put("urlExpiresInSeconds", urlExpiry.toSeconds());
    auditLogService.record(
        staffAccountId,
        AdminAuditAction.DOCUMENT_VIEWED,
        recordType,
        recordId.toString(),
        null,
        metadata);

    Instant expiresAt = Instant.now().plus(urlExpiry);
    List<AdminDocumentViewResponse.Document> documents = new ArrayList<>();
    for (DocumentRef documentRef : documentRefs) {
      String url =
          objectStorageService.createPresignedDownloadUrl(documentRef.objectKey(), urlExpiry);
      documents.add(
          new AdminDocumentViewResponse.Document(
              documentRef.documentId(), documentRef.documentType(), url));
    }
    return new AdminDocumentViewResponse(recordType, recordId, expiresAt, documents);
  }

  /** Draft applications are not submitted yet, so staff may not open their documents. */
  private List<DocumentRef> applicationDocuments(UUID applicationId) {
    Organization application =
        organizationRepository
            .findById(applicationId)
            .filter(found -> found.getVerificationStatus() != VerificationStatus.DRAFT)
            .orElseThrow(() -> new BusinessException(ErrorCode.ADMIN_DOCUMENT_RECORD_NOT_FOUND));

    List<DocumentRef> documentRefs = new ArrayList<>();
    addIfPresent(documentRefs, ID_CARD_FRONT, ID_CARD_FRONT, application.getIdCardFrontKey());
    addIfPresent(documentRefs, ID_CARD_BACK, ID_CARD_BACK, application.getIdCardBackKey());
    addIfPresent(
        documentRefs, BUSINESS_LICENSE, BUSINESS_LICENSE, application.getBusinessLicenseKey());
    return documentRefs;
  }

  /** New documents proposed by the request; current documents are opened via the application. */
  private List<DocumentRef> changeRequestDocuments(UUID changeRequestId) {
    OrganizationChangeRequest changeRequest =
        changeRequestRepository
            .findById(changeRequestId)
            .orElseThrow(() -> new BusinessException(ErrorCode.ADMIN_DOCUMENT_RECORD_NOT_FOUND));
    Map<String, Object> payload = changeRequest.getPayload();
    if (payload == null) {
      return List.of();
    }

    List<DocumentRef> documentRefs = new ArrayList<>();
    addIfPresent(documentRefs, ID_CARD_FRONT, ID_CARD_FRONT, payload.get("idCardFrontKey"));
    addIfPresent(documentRefs, ID_CARD_BACK, ID_CARD_BACK, payload.get("idCardBackKey"));
    addIfPresent(
        documentRefs, BUSINESS_LICENSE, BUSINESS_LICENSE, payload.get("businessLicenseKey"));

    if (payload.get("supportingDocumentKeys") instanceof List<?> supportingKeys) {
      int position = 0;
      for (Object supportingKey : supportingKeys) {
        if (supportingKey instanceof String key && !key.isBlank()) {
          position++;
          String documentId = SUPPORTING_DOCUMENT + "_" + position;
          documentRefs.add(new DocumentRef(documentId, SUPPORTING_DOCUMENT, key));
        }
      }
    }
    return documentRefs;
  }

  private void addIfPresent(
      List<DocumentRef> documentRefs, String documentId, String documentType, Object objectKey) {
    if (objectKey instanceof String key && !key.isBlank()) {
      documentRefs.add(new DocumentRef(documentId, documentType, key));
    }
  }

  private record DocumentRef(String documentId, String documentType, String objectKey) {}
}
