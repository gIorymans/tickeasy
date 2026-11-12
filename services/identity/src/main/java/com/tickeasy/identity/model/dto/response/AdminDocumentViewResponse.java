package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.enums.AdminAuditTargetType;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Short-lived URLs to the documents of one record; the opening is already audited. */
public record AdminDocumentViewResponse(
    AdminAuditTargetType recordType, UUID recordId, Instant expiresAt, List<Document> documents) {

  /**
   * @param documentId stable id within the record, e.g. {@code ID_CARD_FRONT} or {@code
   *     SUPPORTING_DOCUMENT_2}
   * @param documentType {@code ID_CARD_FRONT}, {@code ID_CARD_BACK}, {@code BUSINESS_LICENSE} or
   *     {@code SUPPORTING_DOCUMENT}
   */
  public record Document(String documentId, String documentType, String url) {}
}
