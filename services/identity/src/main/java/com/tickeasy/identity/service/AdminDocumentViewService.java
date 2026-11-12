package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.request.CreateAdminDocumentViewRequest;
import com.tickeasy.identity.model.dto.response.AdminDocumentViewResponse;
import java.util.UUID;

/** Opens identity and legal documents of submitted records for platform staff. */
public interface AdminDocumentViewService {

  AdminDocumentViewResponse openDocuments(
      UUID staffAccountId, CreateAdminDocumentViewRequest request);
}
