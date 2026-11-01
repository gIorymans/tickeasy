package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.enums.OrganizationUploadDocumentType;

/** Result of uploading an organization profile or legal-change document. */
public record OrganizationDocumentUploadResponse(
    String documentKey, OrganizationUploadDocumentType documentType) {}
