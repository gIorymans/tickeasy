package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.request.OrganizerApplicationRequest;
import com.tickeasy.identity.model.dto.request.OrganizerApplicationSubmitRequest;
import com.tickeasy.identity.model.dto.response.OrganizerApplicationResponse;
import com.tickeasy.identity.model.dto.response.OrganizerDocumentResponse;
import com.tickeasy.identity.model.enums.OrganizerDocumentType;
import java.util.UUID;
import org.springframework.web.multipart.MultipartFile;

public interface OrganizerApplicationService {

  OrganizerApplicationResponse create(UUID accountId, OrganizerApplicationRequest request);

  OrganizerApplicationResponse getCurrent(UUID accountId);

  OrganizerApplicationResponse updateCurrent(UUID accountId, OrganizerApplicationRequest request);

  OrganizerApplicationResponse submitCurrent(
      UUID accountId, OrganizerApplicationSubmitRequest request);

  OrganizerDocumentResponse uploadDocument(
      UUID accountId, OrganizerDocumentType documentType, MultipartFile file);
}
