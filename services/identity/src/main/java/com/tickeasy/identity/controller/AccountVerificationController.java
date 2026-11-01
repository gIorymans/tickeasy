package com.tickeasy.identity.controller;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.exception.UnauthorizedException;
import com.tickeasy.identity.model.dto.request.ConfirmStepUpVerificationRequest;
import com.tickeasy.identity.model.dto.request.CreateStepUpVerificationRequest;
import com.tickeasy.identity.model.dto.response.StepUpConfirmationResponse;
import com.tickeasy.identity.model.dto.response.StepUpVerificationResponse;
import com.tickeasy.identity.service.StepUpVerificationService;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/accounts/me/verifications")
@RequiredArgsConstructor
public class AccountVerificationController {

  private final StepUpVerificationService stepUpVerificationService;

  /** Creates an email OTP challenge for a sensitive account operation. */
  @PostMapping
  public ResponseEntity<ApiResponse<StepUpVerificationResponse>> createVerification(
      @Valid @RequestBody CreateStepUpVerificationRequest request) {
    StepUpVerificationResponse response =
        stepUpVerificationService.createChallenge(currentAccountId(), request);
    return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(response));
  }

  /** Confirms a step-up OTP and issues a short-lived single-use token. */
  @PostMapping("/{verificationId}/confirmation")
  public ResponseEntity<ApiResponse<StepUpConfirmationResponse>> confirmVerification(
      @PathVariable UUID verificationId,
      @Valid @RequestBody ConfirmStepUpVerificationRequest request) {
    return ResponseEntity.ok(
        ApiResponse.success(
            stepUpVerificationService.confirmChallenge(
                currentAccountId(), verificationId, request)));
  }

  private UUID currentAccountId() {
    UserContext context = UserContextHolder.get();
    if (context == null) {
      throw new UnauthorizedException();
    }
    return context.getUserId();
  }
}
