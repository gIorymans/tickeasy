package com.tickeasy.identity.model.dto.response;

/** Presigned download response for organization legal documents. */
public record OrganizationDocumentDownloadResponse(
    String documentId, String objectKey, String downloadUrl, long expiresInSeconds) {}
