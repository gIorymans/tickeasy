package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.refund.AdminRefundRequestListQuery;
import com.tickeasy.catalog.model.dto.refund.ApproveRefundRequestRequest;
import com.tickeasy.catalog.model.dto.refund.RefundRequestResponse;
import com.tickeasy.catalog.model.dto.refund.RejectRefundRequestRequest;
import com.tickeasy.catalog.service.RefundRequestService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Platform admin review of organizer refund requests. */
@RestController
@RequestMapping(AdminRefundRequestController.BASE_PATH)
@RequiredArgsConstructor
@Validated
public class AdminRefundRequestController {

  public static final String BASE_PATH = "/api/v1/admin/refund-requests";

  private final RefundRequestService refundRequestService;

  /** Review queue; PENDING_APPROVAL requests oldest first unless another status is asked. */
  @GetMapping
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<PageResponse<RefundRequestResponse>>> list(
      @Valid AdminRefundRequestListQuery query) {
    UserContextHolder.require();
    return ResponseEntity.ok(ApiResponse.success(refundRequestService.listForAdmin(query)));
  }

  /** One refund request; 404 {@code CATALOG_REFUND_REQUEST_NOT_FOUND} when unknown. */
  @GetMapping("/{refundRequestId}")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<RefundRequestResponse>> getDetail(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_REFUND_REQUEST_ID_INVALID")
          String refundRequestId) {
    UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(refundRequestService.getForAdmin(UUID.fromString(refundRequestId))));
  }

  /**
   * Approves the request and starts the refund saga through ORGANIZER_REFUND_APPROVED.
   *
   * @return 200 with the APPROVED request, 409 {@code CATALOG_REFUND_REQUEST_STATUS_INVALID} when
   *     it is no longer waiting for approval
   */
  @PostMapping("/{refundRequestId}/approve")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<RefundRequestResponse>> approve(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_REFUND_REQUEST_ID_INVALID")
          String refundRequestId,
      @Valid @RequestBody(required = false) ApproveRefundRequestRequest request) {
    UserContext admin = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(
            refundRequestService.approve(
                admin.getUserId(), UUID.fromString(refundRequestId), request)));
  }

  /**
   * Rejects the request; Analytics releases its settlement hold through ORGANIZER_REFUND_REJECTED.
   *
   * @return 200 with the REJECTED request, 409 {@code CATALOG_REFUND_REQUEST_STATUS_INVALID} when
   *     it is no longer waiting for approval
   */
  @PostMapping("/{refundRequestId}/rejections")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<RefundRequestResponse>> reject(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_REFUND_REQUEST_ID_INVALID")
          String refundRequestId,
      @Valid @RequestBody RejectRefundRequestRequest request) {
    UserContext admin = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(
            refundRequestService.reject(
                admin.getUserId(), UUID.fromString(refundRequestId), request)));
  }
}
