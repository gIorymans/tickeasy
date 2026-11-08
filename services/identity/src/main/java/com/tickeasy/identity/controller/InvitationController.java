package com.tickeasy.identity.controller;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.exception.UnauthorizedException;
import com.tickeasy.identity.model.dto.response.InvitationAcceptanceResponse;
import com.tickeasy.identity.model.dto.response.InvitationDetailResponse;
import com.tickeasy.identity.service.OrganizationInvitationService;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Token-addressed invitation endpoints used by the invited person. */
@RestController
@RequestMapping("/api/v1/invitations/{invitationToken}")
@RequiredArgsConstructor
public class InvitationController {

  private final OrganizationInvitationService organizationInvitationService;

  /** Public: shows the invitation before the recipient signs in or registers. */
  @GetMapping
  public ResponseEntity<ApiResponse<InvitationDetailResponse>> getInvitation(
      @PathVariable String invitationToken) {
    return ResponseEntity.ok(
        ApiResponse.success(organizationInvitationService.getInvitation(invitationToken)));
  }

  /** Joins the organization; eligibility is checked again at this moment. */
  @PostMapping("/acceptance")
  public ResponseEntity<ApiResponse<InvitationAcceptanceResponse>> acceptInvitation(
      @PathVariable String invitationToken) {
    return ResponseEntity.ok(
        ApiResponse.success(
            organizationInvitationService.acceptInvitation(currentAccountId(), invitationToken)));
  }

  /** Declines the invitation as the invited account. */
  @PostMapping("/rejection")
  public ResponseEntity<ApiResponse<InvitationDetailResponse>> rejectInvitation(
      @PathVariable String invitationToken) {
    return ResponseEntity.ok(
        ApiResponse.success(
            organizationInvitationService.rejectInvitation(currentAccountId(), invitationToken)));
  }

  private UUID currentAccountId() {
    UserContext context = UserContextHolder.get();
    if (context == null || context.getUserId() == null) {
      throw new UnauthorizedException();
    }
    return context.getUserId();
  }
}
