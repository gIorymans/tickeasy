package com.tickeasy.identity.controller;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.exception.UnauthorizedException;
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
import com.tickeasy.identity.service.OrganizationService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/organizations/current")
@RequiredArgsConstructor
public class OrganizationController {

  private final OrganizationService organizationService;

  /** Returns display and operational status information of the current organization. */
  @GetMapping
  public ResponseEntity<ApiResponse<CurrentOrganizationResponse>> getCurrentOrganization() {
    return ResponseEntity.ok(
        ApiResponse.success(organizationService.getCurrentOrganization(currentAccountId())));
  }

  /** Updates organization display details with immediate effect for active ORG_MANAGER. */
  @PatchMapping
  public ResponseEntity<ApiResponse<CurrentOrganizationResponse>> updateCurrentOrganization(
      @Valid @RequestBody UpdateOrganizationProfileRequest request) {
    return ResponseEntity.ok(
        ApiResponse.success(
            organizationService.updateCurrentOrganization(currentAccountId(), request)));
  }

  /** Returns legal and payout bank details of the current organization. */
  @GetMapping("/legal-profile")
  public ResponseEntity<ApiResponse<OrganizationLegalProfileResponse>> getLegalProfile() {
    return ResponseEntity.ok(
        ApiResponse.success(organizationService.getLegalProfile(currentAccountId())));
  }

  /** Returns a short-lived presigned download URL for an organization legal document. */
  @GetMapping("/documents/{documentId}")
  public ResponseEntity<ApiResponse<OrganizationDocumentDownloadResponse>> getDocument(
      @PathVariable String documentId) {
    return ResponseEntity.ok(
        ApiResponse.success(
            organizationService.getOrganizationDocument(currentAccountId(), documentId)));
  }

  /** Uploads a logo or supporting document under the current organization's namespace. */
  @PostMapping(value = "/documents", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public ResponseEntity<ApiResponse<OrganizationDocumentUploadResponse>> uploadDocument(
      @RequestPart("file") MultipartFile file,
      @RequestParam("documentType") OrganizationUploadDocumentType documentType) {
    return ResponseEntity.status(HttpStatus.CREATED)
        .body(
            ApiResponse.success(
                organizationService.uploadOrganizationDocument(
                    currentAccountId(), documentType, file)));
  }

  /** Returns members used by the organization profile and representative transfer flow. */
  @GetMapping("/members")
  public ResponseEntity<ApiResponse<List<OrganizationMemberResponse>>> getMembers() {
    return ResponseEntity.ok(
        ApiResponse.success(organizationService.getOrganizationMembers(currentAccountId())));
  }

  /** Returns legal and bank change requests of the current organization. */
  @GetMapping("/change-requests")
  public ResponseEntity<ApiResponse<List<OrganizationChangeRequestResponse>>> getChangeRequests() {
    return ResponseEntity.ok(
        ApiResponse.success(organizationService.getChangeRequests(currentAccountId())));
  }

  /** Submits a legal and bank change request requiring step-up verification. */
  @PostMapping("/change-requests")
  public ResponseEntity<ApiResponse<OrganizationChangeRequestResponse>> createChangeRequest(
      @Valid @RequestBody CreateOrganizationChangeRequest request) {
    return ResponseEntity.status(HttpStatus.CREATED)
        .body(
            ApiResponse.success(
                organizationService.createChangeRequest(currentAccountId(), request)));
  }

  /** Initiates a transfer of the representative role to another organization manager. */
  @PostMapping("/representative-transfers")
  public ResponseEntity<ApiResponse<RepresentativeTransferResponse>> initiateRepresentativeTransfer(
      @Valid @RequestBody CreateRepresentativeTransferRequest request) {
    return ResponseEntity.status(HttpStatus.CREATED)
        .body(
            ApiResponse.success(
                organizationService.initiateRepresentativeTransfer(currentAccountId(), request)));
  }

  /** Accepts the representative role for an organization by the target manager. */
  @PostMapping("/representative-transfers/{transferId}/acceptance")
  public ResponseEntity<ApiResponse<AcceptRepresentativeTransferResponse>>
      acceptRepresentativeTransfer(
          @PathVariable String transferId,
          @Valid @RequestBody AcceptRepresentativeTransferRequest request) {
    return ResponseEntity.ok(
        ApiResponse.success(
            organizationService.acceptRepresentativeTransfer(
                currentAccountId(), transferId, request)));
  }

  /** Returns the current account's outgoing or incoming pending representative transfer. */
  @GetMapping("/representative-transfers/pending")
  public ResponseEntity<ApiResponse<PendingRepresentativeTransferResponse>>
      getPendingRepresentativeTransfer() {
    return ResponseEntity.ok(
        ApiResponse.success(
            organizationService.getPendingRepresentativeTransfer(currentAccountId())));
  }

  /** Checks eligibility criteria for closing the current organization. */
  @GetMapping("/closure-eligibility")
  public ResponseEntity<ApiResponse<OrganizationClosureEligibilityResponse>>
      checkClosureEligibility() {
    return ResponseEntity.ok(
        ApiResponse.success(organizationService.checkClosureEligibility(currentAccountId())));
  }

  /** Submits an organization closure request by the representative. */
  @PostMapping("/closure-requests")
  public ResponseEntity<ApiResponse<OrganizationClosureResponse>> createClosureRequest(
      @Valid @RequestBody(required = false) CreateOrganizationClosureRequest request) {
    return ResponseEntity.status(HttpStatus.CREATED)
        .body(
            ApiResponse.success(
                organizationService.createClosureRequest(currentAccountId(), request)));
  }

  private UUID currentAccountId() {
    UserContext context = UserContextHolder.get();
    if (context == null || context.getUserId() == null) {
      throw new UnauthorizedException();
    }
    return context.getUserId();
  }
}
