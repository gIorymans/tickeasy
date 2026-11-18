package com.tickeasy.identity.controller;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.exception.UnauthorizedException;
import com.tickeasy.identity.model.dto.request.UpdateOrganizationMemberRoleRequest;
import com.tickeasy.identity.model.dto.response.OrganizationMemberResponse;
import com.tickeasy.identity.model.dto.response.RemoveOrganizationMemberResponse;
import com.tickeasy.identity.service.OrganizationMemberService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Members of the current organization: list, role changes and removals. */
@RestController
@RequestMapping("/api/v1/organizations/current/members")
@RequiredArgsConstructor
public class OrganizationMemberController {

  private final OrganizationMemberService organizationMemberService;

  /** Lists members with their event assignments for ORG_MANAGER and EVENT_MANAGER. */
  @GetMapping
  public ResponseEntity<ApiResponse<List<OrganizationMemberResponse>>> listMembers() {
    return ResponseEntity.ok(
        ApiResponse.success(organizationMemberService.listMembers(currentAccountId())));
  }

  /** Changes a member's role; demoting another ORG_MANAGER requires the representative. */
  @PatchMapping("/{memberId}")
  public ResponseEntity<ApiResponse<OrganizationMemberResponse>> changeMemberRole(
      @PathVariable UUID memberId,
      @Valid @RequestBody UpdateOrganizationMemberRoleRequest request) {
    return ResponseEntity.ok(
        ApiResponse.success(
            organizationMemberService.changeMemberRole(currentAccountId(), memberId, request)));
  }

  /** Removes a member; removing another ORG_MANAGER requires the representative. */
  @DeleteMapping("/{memberId}")
  public ResponseEntity<ApiResponse<RemoveOrganizationMemberResponse>> removeMember(
      @PathVariable UUID memberId) {
    return ResponseEntity.ok(
        ApiResponse.success(organizationMemberService.removeMember(currentAccountId(), memberId)));
  }

  private UUID currentAccountId() {
    UserContext context = UserContextHolder.get();
    if (context == null || context.getUserId() == null) {
      throw new UnauthorizedException();
    }
    return context.getUserId();
  }
}
