package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.parameter.SystemParameterChangeResponse;
import com.tickeasy.catalog.model.dto.parameter.SystemParameterGroupResponse;
import com.tickeasy.catalog.model.dto.parameter.UpdateSystemParameterValuesRequest;
import com.tickeasy.catalog.service.AdminSystemParameterService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.UserRole;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Validated
@RestController
@RequestMapping("/api/v1/admin/system-parameters")
@RequiredArgsConstructor
public class AdminSystemParameterController {

  private final AdminSystemParameterService adminSystemParameterService;

  @GetMapping("/{group}")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<SystemParameterGroupResponse>> getGroup(
      @PathVariable String group) {
    return ResponseEntity.ok(ApiResponse.success(adminSystemParameterService.getGroup(group)));
  }

  @PutMapping("/{group}")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<SystemParameterGroupResponse>> updateGroup(
      @PathVariable String group,
      @Valid @RequestBody(required = false) UpdateSystemParameterValuesRequest request) {
    UserContext admin = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(
            adminSystemParameterService.updateGroup(admin.getUserId(), group, request)));
  }

  @GetMapping("/{group}/history")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<PageResponse<SystemParameterChangeResponse>>> listHistory(
      @PathVariable String group, @Valid PageRequest pageRequest) {
    return ResponseEntity.ok(
        ApiResponse.success(adminSystemParameterService.listHistory(group, pageRequest)));
  }
}
