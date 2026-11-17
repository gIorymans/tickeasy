package com.tickeasy.analytics.organizer.controller;

import com.tickeasy.analytics.organizer.dto.debt.DebtDetailResponse;
import com.tickeasy.analytics.organizer.dto.debt.DebtPageResponse;
import com.tickeasy.analytics.organizer.dto.debt.DebtPaymentResponse;
import com.tickeasy.analytics.organizer.dto.debt.SubmitDebtPaymentRequest;
import com.tickeasy.analytics.organizer.service.OrganizerDebtService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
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
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** Debts of the current organization and the transfers submitted for them; managers only. */
@RestController
@RequestMapping(OrganizerDebtController.BASE_PATH)
@RequiredArgsConstructor
public class OrganizerDebtController {
  public static final String BASE_PATH = "/api/v1/organizations/current/debts";

  private final OrganizerDebtService debts;

  /** Lists debts with the organization's unpaid total, newest first by default. */
  @GetMapping
  @RequireRole(UserRole.ORG_MANAGER)
  public ResponseEntity<ApiResponse<DebtPageResponse>> list(
      @RequestParam(required = false) String status, @Valid SortablePageRequest pageRequest) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            debts.list(actor.getOrganizationId(), actor.getUserId(), status, pageRequest)));
  }

  /** Gets a debt with its payments, newest first. */
  @GetMapping("/{debtId}")
  @RequireRole(UserRole.ORG_MANAGER)
  public ResponseEntity<ApiResponse<DebtDetailResponse>> get(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "ANALYTICS_DEBT_ID_INVALID")
          String debtId) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            debts.get(actor.getOrganizationId(), actor.getUserId(), UUID.fromString(debtId))));
  }

  /**
   * Submits a bank transfer with its proof (multipart part {@code proof}) for the whole remaining
   * debt. The debt stays UNPAID until an accountant verifies the payment.
   */
  @PostMapping(value = "/{debtId}/payments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  @RequireRole(UserRole.ORG_MANAGER)
  public ResponseEntity<ApiResponse<DebtPaymentResponse>> submitPayment(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "ANALYTICS_DEBT_ID_INVALID")
          String debtId,
      @Valid @ModelAttribute SubmitDebtPaymentRequest request,
      @RequestPart("proof") MultipartFile proof) {
    UserContext actor = UserContextHolder.requireOrganization();
    DebtPaymentResponse payment =
        debts.submitPayment(
            actor.getOrganizationId(), actor.getUserId(), UUID.fromString(debtId), request, proof);
    return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(payment));
  }
}
