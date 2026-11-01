package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.request.AcceptRepresentativeTransferRequest;
import com.tickeasy.identity.model.dto.request.CreateOrganizationChangeRequest;
import com.tickeasy.identity.model.dto.request.CreateOrganizationClosureRequest;
import com.tickeasy.identity.model.dto.request.CreateRepresentativeTransferRequest;
import com.tickeasy.identity.model.dto.request.UpdateOrganizationProfileRequest;
import com.tickeasy.identity.model.dto.response.AcceptRepresentativeTransferResponse;
import com.tickeasy.identity.model.dto.response.CurrentOrganizationResponse;
import com.tickeasy.identity.model.dto.response.OrganizationChangeRequestResponse;
import com.tickeasy.identity.model.dto.response.OrganizationClosureEligibilityResponse;
import com.tickeasy.identity.model.dto.response.OrganizationClosureResponse;
import com.tickeasy.identity.model.dto.response.OrganizationDocumentDownloadResponse;
import com.tickeasy.identity.model.dto.response.OrganizationDocumentUploadResponse;
import com.tickeasy.identity.model.dto.response.OrganizationLegalProfileResponse;
import com.tickeasy.identity.model.dto.response.OrganizationMemberResponse;
import com.tickeasy.identity.model.dto.response.PendingRepresentativeTransferResponse;
import com.tickeasy.identity.model.dto.response.RepresentativeTransferResponse;
import com.tickeasy.identity.model.enums.OrganizationUploadDocumentType;
import java.util.List;
import java.util.UUID;
import org.springframework.web.multipart.MultipartFile;

public interface OrganizationService {

  CurrentOrganizationResponse getCurrentOrganization(UUID accountId);

  CurrentOrganizationResponse updateCurrentOrganization(
      UUID accountId, UpdateOrganizationProfileRequest request);

  OrganizationLegalProfileResponse getLegalProfile(UUID accountId);

  OrganizationDocumentDownloadResponse getOrganizationDocument(UUID accountId, String documentId);

  OrganizationDocumentUploadResponse uploadOrganizationDocument(
      UUID accountId, OrganizationUploadDocumentType documentType, MultipartFile file);

  List<OrganizationMemberResponse> getOrganizationMembers(UUID accountId);

  List<OrganizationChangeRequestResponse> getChangeRequests(UUID accountId);

  OrganizationChangeRequestResponse createChangeRequest(
      UUID accountId, CreateOrganizationChangeRequest request);

  RepresentativeTransferResponse initiateRepresentativeTransfer(
      UUID accountId, CreateRepresentativeTransferRequest request);

  AcceptRepresentativeTransferResponse acceptRepresentativeTransfer(
      UUID accountId, String transferId, AcceptRepresentativeTransferRequest request);

  PendingRepresentativeTransferResponse getPendingRepresentativeTransfer(UUID accountId);

  OrganizationClosureEligibilityResponse checkClosureEligibility(UUID accountId);

  OrganizationClosureResponse createClosureRequest(
      UUID accountId, CreateOrganizationClosureRequest request);
}
