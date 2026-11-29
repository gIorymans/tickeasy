package com.tickeasy.booking.controller;

import com.tickeasy.booking.model.dto.refund.RefundBatchItemResponse;
import com.tickeasy.booking.model.dto.refund.RefundBatchProgressResponse;
import com.tickeasy.booking.service.RefundBatchService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.idempotency.Idempotent;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Validated
@RestController
@RequestMapping("/api/v1/admin/refund-batches")
@RequiredArgsConstructor
public class AdminRefundBatchController {

  private final RefundBatchService refundBatchService;

  @GetMapping
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<RefundBatchProgressResponse>> getRefundBatchByRequest(
      @RequestParam @Pattern(regexp = Patterns.UUID, message = "BOOKING_REFUND_BATCH_NOT_FOUND")
          String refundRequestId) {
    UserContextHolder.require();
    RefundBatchProgressResponse response =
        refundBatchService.getRefundBatchByRefundRequestId(UUID.fromString(refundRequestId));
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(ApiResponse.success(response));
  }

  @GetMapping("/{refundBatchId}")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<RefundBatchProgressResponse>> getRefundBatch(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "BOOKING_REFUND_BATCH_NOT_FOUND")
          String refundBatchId) {
    UserContextHolder.require();
    RefundBatchProgressResponse response =
        refundBatchService.getRefundBatch(UUID.fromString(refundBatchId));
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(ApiResponse.success(response));
  }

  @PostMapping("/{refundBatchId}/items/{itemId}/retry")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  @Idempotent(scope = "admin.refund-batches.items.retry")
  public ResponseEntity<ApiResponse<RefundBatchItemResponse>> retryItem(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "BOOKING_REFUND_BATCH_NOT_FOUND")
          String refundBatchId,
      @PathVariable
          @Pattern(regexp = Patterns.UUID, message = "BOOKING_REFUND_BATCH_ITEM_NOT_FOUND")
          String itemId) {
    UserContext actor = UserContextHolder.require();
    RefundBatchItemResponse response =
        refundBatchService.retryActionRequiredItem(
            UUID.fromString(refundBatchId), UUID.fromString(itemId), actor.getUserId());
    return ResponseEntity.ok(ApiResponse.success(response, "Refund batch item queued for retry"));
  }
}
