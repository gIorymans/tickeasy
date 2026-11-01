package com.tickeasy.booking.controller;

import com.tickeasy.booking.model.dto.voucher.CreateVoucherRequest;
import com.tickeasy.booking.model.dto.voucher.UpdateVoucherRequest;
import com.tickeasy.booking.model.dto.voucher.VoucherResponse;
import com.tickeasy.booking.service.VoucherService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.enums.UserRole;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Vouchers the current organization sponsors for one of its events. */
@RestController
@RequestMapping("/api/v1/organizations/current/events/{eventId}/vouchers")
@RequiredArgsConstructor
public class OrganizerVoucherController {
  public static final String ORGANIZATION_ID_HEADER = "X-Organization-Id";

  private final VoucherService voucherService;

  /** Lists the event's vouchers, newest first. */
  @GetMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ApiResponse<List<VoucherResponse>> list(
      @RequestHeader(value = ORGANIZATION_ID_HEADER, required = false) String organizationId,
      @PathVariable String eventId) {
    return ApiResponse.success(voucherService.list(organizationId, eventId));
  }

  /** Creates a draft voucher for the event. */
  @PostMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<VoucherResponse>> create(
      @RequestHeader(value = ORGANIZATION_ID_HEADER, required = false) String organizationId,
      @PathVariable String eventId,
      @Valid @RequestBody CreateVoucherRequest request) {
    VoucherResponse response =
        voucherService.create(organizationId, currentAccountId(), eventId, request);
    return ResponseEntity.created(
            URI.create(
                "/api/v1/organizations/current/events/"
                    + response.getEventId()
                    + "/vouchers/"
                    + response.getId()))
        .body(ApiResponse.created(response));
  }

  /** Gets one voucher of the event. */
  @GetMapping("/{voucherId}")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ApiResponse<VoucherResponse> get(
      @RequestHeader(value = ORGANIZATION_ID_HEADER, required = false) String organizationId,
      @PathVariable String eventId,
      @PathVariable String voucherId) {
    return ApiResponse.success(voucherService.get(organizationId, eventId, voucherId));
  }

  /** Changes the given fields of a voucher; omitted fields keep their value. */
  @PatchMapping("/{voucherId}")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ApiResponse<VoucherResponse> update(
      @RequestHeader(value = ORGANIZATION_ID_HEADER, required = false) String organizationId,
      @PathVariable String eventId,
      @PathVariable String voucherId,
      @Valid @RequestBody UpdateVoucherRequest request) {
    return ApiResponse.success(
        voucherService.update(organizationId, currentAccountId(), eventId, voucherId, request));
  }

  /** Stops an active voucher from applying to new orders. */
  @PostMapping("/{voucherId}/pause")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ApiResponse<VoucherResponse> pause(
      @RequestHeader(value = ORGANIZATION_ID_HEADER, required = false) String organizationId,
      @PathVariable String eventId,
      @PathVariable String voucherId) {
    return ApiResponse.success(
        voucherService.pause(organizationId, currentAccountId(), eventId, voucherId));
  }

  /** Publishes a draft voucher or resumes a paused one. */
  @PostMapping("/{voucherId}/activate")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ApiResponse<VoucherResponse> activate(
      @RequestHeader(value = ORGANIZATION_ID_HEADER, required = false) String organizationId,
      @PathVariable String eventId,
      @PathVariable String voucherId) {
    return ApiResponse.success(
        voucherService.activate(organizationId, currentAccountId(), eventId, voucherId));
  }

  /** {@code @RequireRole} has already rejected requests without an authenticated user. */
  private static UUID currentAccountId() {
    return UserContextHolder.get().getUserId();
  }
}
