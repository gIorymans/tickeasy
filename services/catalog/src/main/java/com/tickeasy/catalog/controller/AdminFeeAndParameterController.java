package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.event.CreateFeeRateOverrideRequest;
import com.tickeasy.catalog.model.dto.event.DefaultFeeRateResponse;
import com.tickeasy.catalog.model.dto.event.FeeRateOverrideListQuery;
import com.tickeasy.catalog.model.dto.event.FeeRateOverrideResponse;
import com.tickeasy.catalog.model.dto.event.SystemParametersResponse;
import com.tickeasy.catalog.model.dto.event.UpdateDefaultFeeRateRequest;
import com.tickeasy.catalog.model.dto.event.UpdateFeeRateOverrideRequest;
import com.tickeasy.catalog.model.dto.event.UpdateSystemParametersRequest;
import com.tickeasy.catalog.service.AdminFeeAndParameterService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Administrator endpoints for managing platform fee rates, overrides, and system parameters. */
@RestController
@RequestMapping(AdminFeeAndParameterController.BASE_PATH)
@RequiredArgsConstructor
@Validated
public class AdminFeeAndParameterController {

  public static final String BASE_PATH = "/api/v1/admin";

  private final AdminFeeAndParameterService adminFeeAndParameterService;

  /** Retrieves the platform default commission and payment gateway fee configuration. */
  @GetMapping("/fee-rates/default")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<DefaultFeeRateResponse>> getDefaultFeeRate() {
    UserContext admin = UserContextHolder.require();
    admin.getUserId();
    return ResponseEntity.ok(ApiResponse.success(adminFeeAndParameterService.getDefaultFeeRate()));
  }

  /** Updates the platform default commission and payment gateway fee configuration. */
  @PutMapping("/fee-rates/default")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<DefaultFeeRateResponse>> updateDefaultFeeRate(
      @Valid @RequestBody UpdateDefaultFeeRateRequest request) {
    UserContext admin = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(
            adminFeeAndParameterService.updateDefaultFeeRate(admin.getUserId(), request)));
  }

  /** Lists active fee rate overrides with optional scope and target filtering. */
  @GetMapping("/fee-rates/overrides")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<PageResponse<FeeRateOverrideResponse>>> listOverrides(
      @Valid FeeRateOverrideListQuery query) {
    UserContext admin = UserContextHolder.require();
    admin.getUserId();
    return ResponseEntity.ok(ApiResponse.success(adminFeeAndParameterService.listOverrides(query)));
  }

  /** Creates a new fee rate override for an organization or an unlocked event. */
  @PostMapping("/fee-rates/overrides")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<FeeRateOverrideResponse>> createOverride(
      @Valid @RequestBody CreateFeeRateOverrideRequest request) {
    UserContext admin = UserContextHolder.require();
    return ResponseEntity.status(HttpStatus.CREATED)
        .body(
            ApiResponse.success(
                adminFeeAndParameterService.createOverride(admin.getUserId(), request)));
  }

  /** Updates an existing fee rate override if the target event has not locked its fee. */
  @PutMapping("/fee-rates/overrides/{overrideId}")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<FeeRateOverrideResponse>> updateOverride(
      @PathVariable
          @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_FEE_OVERRIDE_ID_INVALID")
          String overrideId,
      @Valid @RequestBody UpdateFeeRateOverrideRequest request) {
    UserContext admin = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(
            adminFeeAndParameterService.updateOverride(admin.getUserId(), overrideId, request)));
  }

  /** Soft-deletes an active fee rate override if the target event has not locked its fee. */
  @DeleteMapping("/fee-rates/overrides/{overrideId}")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<Void>> deleteOverride(
      @PathVariable
          @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_FEE_OVERRIDE_ID_INVALID")
          String overrideId) {
    UserContext admin = UserContextHolder.require();
    adminFeeAndParameterService.deleteOverride(admin.getUserId(), overrideId);
    return ResponseEntity.ok(ApiResponse.success(null, "Fee rate override deleted"));
  }

  /** Retrieves the platform operational system parameters. */
  @GetMapping("/system-parameters")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<SystemParametersResponse>> getSystemParameters() {
    UserContext admin = UserContextHolder.require();
    admin.getUserId();
    return ResponseEntity.ok(
        ApiResponse.success(adminFeeAndParameterService.getSystemParameters()));
  }

  /** Updates the platform operational system parameters. */
  @PutMapping("/system-parameters")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<SystemParametersResponse>> updateSystemParameters(
      @Valid @RequestBody UpdateSystemParametersRequest request) {
    UserContext admin = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(
            adminFeeAndParameterService.updateSystemParameters(admin.getUserId(), request)));
  }
}
