package com.tickeasy.identity.controller;

import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.identity.model.dto.request.PasswordResetConfirmRequest;
import com.tickeasy.identity.model.dto.request.PasswordResetRequest;
import com.tickeasy.identity.model.dto.response.PasswordResetConfirmResponse;
import com.tickeasy.identity.model.dto.response.PasswordResetResponse;
import com.tickeasy.identity.service.PasswordResetService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/password-resets")
@RequiredArgsConstructor
public class PasswordResetController {

  private final PasswordResetService passwordResetService;

  /** Requests a password reset without revealing whether the email is registered. */
  @PostMapping
  public ResponseEntity<ApiResponse<PasswordResetResponse>> requestReset(
      @Valid @RequestBody PasswordResetRequest request) {
    return ResponseEntity.ok(ApiResponse.success(passwordResetService.requestReset(request)));
  }

  /** Confirms the reset OTP, changes the password, and revokes existing refresh tokens. */
  @PostMapping("/confirm")
  public ResponseEntity<ApiResponse<PasswordResetConfirmResponse>> confirmReset(
      @Valid @RequestBody PasswordResetConfirmRequest request) {
    return ResponseEntity.ok(ApiResponse.success(passwordResetService.confirmReset(request)));
  }
}
