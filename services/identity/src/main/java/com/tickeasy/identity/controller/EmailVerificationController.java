package com.tickeasy.identity.controller;

import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.identity.model.dto.request.ConfirmEmailVerificationRequest;
import com.tickeasy.identity.model.dto.request.SendEmailVerificationRequest;
import com.tickeasy.identity.model.dto.response.AuthSessionResponse;
import com.tickeasy.identity.model.dto.response.SendEmailVerificationResponse;
import com.tickeasy.identity.service.RegistrationService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/email-verifications")
@RequiredArgsConstructor
public class EmailVerificationController {

  private final RegistrationService registrationService;

  @PostMapping
  public ResponseEntity<ApiResponse<SendEmailVerificationResponse>> resendVerification(
      @Valid @RequestBody SendEmailVerificationRequest request) {
    SendEmailVerificationResponse response = registrationService.resendVerification(request);
    return ResponseEntity.ok(ApiResponse.success(response));
  }

  @PostMapping("/confirm")
  public ResponseEntity<ApiResponse<AuthSessionResponse>> confirmVerification(
      @Valid @RequestBody ConfirmEmailVerificationRequest request) {
    AuthSessionResponse response = registrationService.confirmVerification(request);
    return ResponseEntity.ok(ApiResponse.success(response));
  }
}
