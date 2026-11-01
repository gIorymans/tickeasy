package com.tickeasy.booking.controller;

import com.tickeasy.booking.model.dto.voucher.CreatePlatformVoucherRequest;
import com.tickeasy.booking.model.dto.voucher.PlatformVoucherResponse;
import com.tickeasy.booking.model.dto.voucher.UpdatePlatformVoucherRequest;
import com.tickeasy.booking.model.dto.voucher.VoucherUsageResponse;
import com.tickeasy.booking.service.AdminVoucherService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.dto.SortablePageRequest;
import com.tickeasy.common.enums.UserRole;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Vouchers funded by Tickeasy, managed by platform admins (ADMIN TASK 17). */
@RestController
@RequestMapping("/api/v1/admin/vouchers")
@RequiredArgsConstructor
public class AdminVoucherController {
  private static final String BASE_PATH = "/api/v1/admin/vouchers";

  private final AdminVoucherService adminVoucherService;

  /** Lists platform vouchers, filtered by derived status, code keyword and target type. */
  @GetMapping
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ApiResponse<PageResponse<PlatformVoucherResponse>> list(
      @RequestParam(required = false) String status,
      @RequestParam(required = false) String keyword,
      @RequestParam(required = false) String targetType,
      @Valid SortablePageRequest pageRequest) {
    return ApiResponse.success(adminVoucherService.list(status, keyword, targetType, pageRequest));
  }

  /** Creates a draft platform voucher. */
  @PostMapping
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<PlatformVoucherResponse>> create(
      @Valid @RequestBody CreatePlatformVoucherRequest request) {
    PlatformVoucherResponse response = adminVoucherService.create(currentAccountId(), request);
    return ResponseEntity.created(URI.create(BASE_PATH + "/" + response.getId()))
        .body(ApiResponse.created(response));
  }

  /** Gets one platform voucher with the budget spent so far. */
  @GetMapping("/{voucherId}")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ApiResponse<PlatformVoucherResponse> get(@PathVariable String voucherId) {
    return ApiResponse.success(adminVoucherService.get(voucherId));
  }

  /** Changes the given fields of a platform voucher; omitted fields keep their value. */
  @PatchMapping("/{voucherId}")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ApiResponse<PlatformVoucherResponse> update(
      @PathVariable String voucherId, @Valid @RequestBody UpdatePlatformVoucherRequest request) {
    return ApiResponse.success(adminVoucherService.update(currentAccountId(), voucherId, request));
  }

  /** Stops an active platform voucher from applying to new orders. */
  @PostMapping("/{voucherId}/pause")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ApiResponse<PlatformVoucherResponse> pause(@PathVariable String voucherId) {
    return ApiResponse.success(adminVoucherService.pause(currentAccountId(), voucherId));
  }

  /** Publishes a draft or resumes a paused platform voucher. */
  @PostMapping("/{voucherId}/activate")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ApiResponse<PlatformVoucherResponse> activate(@PathVariable String voucherId) {
    return ApiResponse.success(adminVoucherService.activate(currentAccountId(), voucherId));
  }

  /** Lists the orders that used a platform voucher, latest first by default. */
  @GetMapping("/{voucherId}/usages")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ApiResponse<PageResponse<VoucherUsageResponse>> listUsages(
      @PathVariable String voucherId, @Valid SortablePageRequest pageRequest) {
    return ApiResponse.success(adminVoucherService.listUsages(voucherId, pageRequest));
  }

  /** {@code @RequireRole} has already rejected requests without an authenticated user. */
  private static UUID currentAccountId() {
    return UserContextHolder.get().getUserId();
  }
}
