package com.tickeasy.identity.controller;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.exception.UnauthorizedException;
import com.tickeasy.identity.model.dto.response.CurrentMembershipResponse;
import com.tickeasy.identity.model.dto.response.LeaveMembershipResponse;
import com.tickeasy.identity.service.OrganizationMembershipService;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/memberships/current")
@RequiredArgsConstructor
public class MembershipController {

  private final OrganizationMembershipService organizationMembershipService;

  /** Returns active organization membership and permissions for the authenticated account. */
  @GetMapping
  public ResponseEntity<ApiResponse<CurrentMembershipResponse>> getCurrentMembership() {
    return ResponseEntity.ok(
        ApiResponse.success(
            organizationMembershipService.getCurrentMembership(currentAccountId())));
  }

  /** Allows a non-representative member to leave their current active organization. */
  @DeleteMapping
  public ResponseEntity<ApiResponse<LeaveMembershipResponse>> leaveCurrentOrganization() {
    return ResponseEntity.ok(
        ApiResponse.success(
            organizationMembershipService.leaveCurrentOrganization(currentAccountId())));
  }

  private UUID currentAccountId() {
    UserContext context = UserContextHolder.get();
    if (context == null || context.getUserId() == null) {
      throw new UnauthorizedException();
    }
    return context.getUserId();
  }
}
