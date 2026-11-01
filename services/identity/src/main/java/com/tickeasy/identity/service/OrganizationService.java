package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.AcceptRepresentativeTransferRequest;
import com.tickeasy.identity.model.dto.AcceptRepresentativeTransferResponse;
import com.tickeasy.identity.model.dto.CreateOrganizationChangeRequest;
import com.tickeasy.identity.model.dto.CreateRepresentativeTransferRequest;
import com.tickeasy.identity.model.dto.CurrentOrganizationResponse;
import com.tickeasy.identity.model.dto.OrganizationChangeRequestResponse;
import com.tickeasy.identity.model.dto.OrganizationDocumentDownloadResponse;
import com.tickeasy.identity.model.dto.OrganizationLegalProfileResponse;
import com.tickeasy.identity.model.dto.RepresentativeTransferResponse;
import com.tickeasy.identity.model.dto.UpdateOrganizationProfileRequest;
import java.util.List;
import java.util.UUID;

public interface OrganizationService {

  CurrentOrganizationResponse getCurrentOrganization(UUID accountId);

  CurrentOrganizationResponse updateCurrentOrganization(
      UUID accountId, UpdateOrganizationProfileRequest request);

  OrganizationLegalProfileResponse getLegalProfile(UUID accountId);

  OrganizationDocumentDownloadResponse getOrganizationDocument(UUID accountId, String documentId);

  List<OrganizationChangeRequestResponse> getChangeRequests(UUID accountId);

  OrganizationChangeRequestResponse createChangeRequest(
      UUID accountId, CreateOrganizationChangeRequest request);

  RepresentativeTransferResponse initiateRepresentativeTransfer(
      UUID accountId, CreateRepresentativeTransferRequest request);

  AcceptRepresentativeTransferResponse acceptRepresentativeTransfer(
      UUID accountId, String transferId, AcceptRepresentativeTransferRequest request);
}
