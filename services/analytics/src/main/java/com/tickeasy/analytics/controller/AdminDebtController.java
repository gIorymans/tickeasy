package com.tickeasy.analytics.controller;

import com.tickeasy.analytics.model.dto.debt.AdminDebtDetailResponse;
import com.tickeasy.analytics.model.dto.debt.AdminDebtPaymentResponse;
import com.tickeasy.analytics.model.dto.debt.AdminDebtSummaryResponse;
import com.tickeasy.analytics.model.dto.debt.RecordAdminDebtPaymentRequest;
import com.tickeasy.analytics.model.dto.debt.RejectDebtPaymentRequest;
import com.tickeasy.analytics.service.AdminDebtService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.dto.SortablePageRequest;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@Validated
@RestController
@RequestMapping(AdminDebtController.BASE_PATH)
@RequiredArgsConstructor
public class AdminDebtController {

  public static final String BASE_PATH = "/api/v1/admin";

  private final AdminDebtService adminDebtService;

  @GetMapping("/debts")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<PageResponse<AdminDebtSummaryResponse>>> list(
      @RequestParam(required = false) String status,
      @RequestParam(required = false) @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
          String orgId,
      @RequestParam(required = false)
          @Pattern(regexp = Patterns.UUID, message = "ANALYTICS_EVENT_ID_INVALID")
          String eventId,
      @RequestParam(required = false) String reason,
      @RequestParam(required = false) String keyword,
      @Valid SortablePageRequest pageRequest) {
    UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(
            adminDebtService.list(
                status, parseUuid(orgId), parseUuid(eventId), reason, keyword, pageRequest)));
  }

  @GetMapping("/debts/{debtId}")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<AdminDebtDetailResponse>> get(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "ANALYTICS_DEBT_ID_INVALID")
          String debtId) {
    UserContextHolder.require();
    return ResponseEntity.ok(ApiResponse.success(adminDebtService.get(UUID.fromString(debtId))));
  }

  @PostMapping(value = "/debts/{debtId}/payments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<AdminDebtPaymentResponse>> recordPayment(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "ANALYTICS_DEBT_ID_INVALID")
          String debtId,
      @Valid @ModelAttribute RecordAdminDebtPaymentRequest request,
      @RequestPart("proof") MultipartFile proof) {
    UserContext actor = UserContextHolder.require();
    AdminDebtPaymentResponse payment =
        adminDebtService.recordPayment(actor.getUserId(), UUID.fromString(debtId), request, proof);
    return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(payment));
  }

  @PostMapping("/debt-payments/{paymentId}/verify")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<AdminDebtPaymentResponse>> verifyPayment(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
          String paymentId) {
    UserContext actor = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(
            adminDebtService.verifyPayment(actor.getUserId(), UUID.fromString(paymentId))));
  }

  @PostMapping("/debt-payments/{paymentId}/rejections")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<AdminDebtPaymentResponse>> rejectPayment(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String paymentId,
      @RequestBody(required = false) RejectDebtPaymentRequest request) {
    UserContext actor = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(
            adminDebtService.rejectPayment(
                actor.getUserId(), UUID.fromString(paymentId), request)));
  }

  private static UUID parseUuid(String raw) {
    return raw == null || raw.isBlank() ? null : UUID.fromString(raw);
  }
}
