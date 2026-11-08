package com.tickeasy.identity.controller;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.exception.UnauthorizedException;
import com.tickeasy.identity.model.dto.request.CreateOrganizationInvitationRequest;
import com.tickeasy.identity.model.dto.request.RevokeOrganizationInvitationsRequest;
import com.tickeasy.identity.model.dto.response.OrganizationInvitationResponse;
import com.tickeasy.identity.model.dto.response.RevokeOrganizationInvitationsResponse;
import com.tickeasy.identity.model.enums.OrganizationInvitationStatus;
import com.tickeasy.identity.service.OrganizationInvitationService;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Staff invitations managed by ORG_MANAGER members of the current organization. */
@RestController
@RequestMapping("/api/v1/organizations/current/invitations")
@RequiredArgsConstructor
public class OrganizationInvitationController {

  private final OrganizationInvitationService organizationInvitationService;

  /** Lists invitations newest first; {@code status=EXPIRED} includes open ones past expiry. */
  @GetMapping
  public ResponseEntity<ApiResponse<PageResponse<OrganizationInvitationResponse>>> listInvitations(
      @RequestParam(required = false) OrganizationInvitationStatus status,
      @Valid PageRequest pageRequest) {
    return ResponseEntity.ok(
        ApiResponse.success(
            organizationInvitationService.listInvitations(
                currentAccountId(), status, pageRequest)));
  }

  /** Invites an email with a role; the invitation link is emailed and expires after 7 days. */
  @PostMapping
  public ResponseEntity<ApiResponse<OrganizationInvitationResponse>> createInvitation(
      @Valid @RequestBody CreateOrganizationInvitationRequest request) {
    return ResponseEntity.status(HttpStatus.CREATED)
        .body(
            ApiResponse.success(
                organizationInvitationService.createInvitation(currentAccountId(), request)));
  }

  /** Re-issues an expired invitation with a new link and a fresh 7-day validity. */
  @PostMapping("/{invitationId}/resend")
  public ResponseEntity<ApiResponse<OrganizationInvitationResponse>> resendInvitation(
      @PathVariable UUID invitationId) {
    return ResponseEntity.ok(
        ApiResponse.success(
            organizationInvitationService.resendInvitation(currentAccountId(), invitationId)));
  }

  /** Revokes one invitation that has not been accepted or rejected. */
  @DeleteMapping("/{invitationId}")
  public ResponseEntity<ApiResponse<OrganizationInvitationResponse>> revokeInvitation(
      @PathVariable UUID invitationId) {
    return ResponseEntity.ok(
        ApiResponse.success(
            organizationInvitationService.revokeInvitation(currentAccountId(), invitationId)));
  }

  /** Revokes several invitations atomically; any non-revocable id aborts the whole request. */
  @PostMapping("/revocations")
  public ResponseEntity<ApiResponse<RevokeOrganizationInvitationsResponse>> revokeInvitations(
      @Valid @RequestBody RevokeOrganizationInvitationsRequest request) {
    return ResponseEntity.ok(
        ApiResponse.success(
            organizationInvitationService.revokeInvitations(currentAccountId(), request)));
  }

  private UUID currentAccountId() {
    UserContext context = UserContextHolder.get();
    if (context == null || context.getUserId() == null) {
      throw new UnauthorizedException();
    }
    return context.getUserId();
  }
}
