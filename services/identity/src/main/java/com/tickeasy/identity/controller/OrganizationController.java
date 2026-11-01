package com.tickeasy.identity.controller;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.exception.UnauthorizedException;
import com.tickeasy.identity.model.dto.CurrentOrganizationResponse;
import com.tickeasy.identity.model.dto.UpdateOrganizationProfileRequest;
import com.tickeasy.identity.service.OrganizationService;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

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

  private UUID currentAccountId() {
    UserContext context = UserContextHolder.get();
    if (context == null || context.getUserId() == null) {
      throw new UnauthorizedException();
    }
    return context.getUserId();
  }
}
