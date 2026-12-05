package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.event.ChangeRequestImpactResponse;
import com.tickeasy.catalog.service.ChangeRequestImpactService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(AdminEventChangeRequestController.BASE_PATH)
@RequiredArgsConstructor
@Validated
public class AdminChangeRequestImpactController {

  private final ChangeRequestImpactService impacts;

  @GetMapping("/{requestId}/impact")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<ChangeRequestImpactResponse>> getImpact(
      @PathVariable
          @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_CHANGE_REQUEST_ID_INVALID")
          String requestId) {
    UserContextHolder.require();
    return ResponseEntity.ok(ApiResponse.success(impacts.getImpact(requestId)));
  }
}
