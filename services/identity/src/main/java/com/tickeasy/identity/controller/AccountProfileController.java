package com.tickeasy.identity.controller;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.exception.UnauthorizedException;
import com.tickeasy.identity.model.dto.request.ChangePasswordRequest;
import com.tickeasy.identity.model.dto.request.DeleteAccountRequest;
import com.tickeasy.identity.model.dto.request.UpdateAccountRequest;
import com.tickeasy.identity.model.dto.response.AccountResponse;
import com.tickeasy.identity.model.dto.response.AvatarResponse;
import com.tickeasy.identity.model.dto.response.DeleteAccountResponse;
import com.tickeasy.identity.model.dto.response.DeleteAvatarResponse;
import com.tickeasy.identity.model.dto.response.DeletionEligibilityResponse;
import com.tickeasy.identity.model.dto.response.PasswordUpdatedResponse;
import com.tickeasy.identity.model.dto.response.ProfileResponse;
import com.tickeasy.identity.service.AccountDeletionService;
import com.tickeasy.identity.service.AccountProfileService;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/accounts/me")
@RequiredArgsConstructor
public class AccountProfileController {

  private static final String BEARER_PREFIX = "Bearer ";

  private final AccountProfileService accountProfileService;
  private final AccountDeletionService accountDeletionService;

  /** Returns the authenticated account and its active roles and membership. */
  @GetMapping
  public ResponseEntity<ApiResponse<AccountResponse>> getAccount() {
    return ResponseEntity.ok(
        ApiResponse.success(accountProfileService.getAccount(currentAccountId())));
  }

  /** Applies a partial update to the authenticated account. */
  @PatchMapping
  public ResponseEntity<ApiResponse<AccountResponse>> updateAccount(
      @Valid @RequestBody UpdateAccountRequest request) {
    return ResponseEntity.ok(
        ApiResponse.success(accountProfileService.updateAccount(currentAccountId(), request)));
  }

  /** Returns the authenticated account's checkout profile. */
  @GetMapping("/profile")
  public ResponseEntity<ApiResponse<ProfileResponse>> getProfile() {
    return ResponseEntity.ok(
        ApiResponse.success(accountProfileService.getProfile(currentAccountId())));
  }

  /** Applies a partial update to the authenticated account's checkout profile. */
  @PatchMapping("/profile")
  public ResponseEntity<ApiResponse<ProfileResponse>> updateProfile(
      @Valid @RequestBody UpdateAccountRequest request) {
    return ResponseEntity.ok(
        ApiResponse.success(accountProfileService.updateProfile(currentAccountId(), request)));
  }

  /** Replaces the authenticated account's avatar with a validated image upload. */
  @PutMapping(value = "/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public ResponseEntity<ApiResponse<AvatarResponse>> replaceAvatar(
      @RequestPart("file") MultipartFile file) {
    return ResponseEntity.ok(
        ApiResponse.success(accountProfileService.replaceAvatar(currentAccountId(), file)));
  }

  /** Deletes the authenticated account's current avatar. */
  @DeleteMapping("/avatar")
  public ResponseEntity<ApiResponse<DeleteAvatarResponse>> deleteAvatar() {
    return ResponseEntity.ok(
        ApiResponse.success(accountProfileService.deleteAvatar(currentAccountId())));
  }

  /** Changes or initially sets the authenticated account's password. */
  @PutMapping("/password")
  public ResponseEntity<ApiResponse<PasswordUpdatedResponse>> changePassword(
      @Valid @RequestBody ChangePasswordRequest request) {
    return ResponseEntity.ok(
        ApiResponse.success(accountProfileService.changePassword(currentAccountId(), request)));
  }

  /** Returns the active constraints that prevent deleting the authenticated account. */
  @GetMapping("/deletion-eligibility")
  public ResponseEntity<ApiResponse<DeletionEligibilityResponse>> getDeletionEligibility() {
    return ResponseEntity.ok(
        ApiResponse.success(accountDeletionService.checkEligibility(currentAccountId())));
  }

  /** Anonymizes and disables the authenticated account when every constraint is satisfied. */
  @DeleteMapping
  public ResponseEntity<ApiResponse<DeleteAccountResponse>> deleteAccount(
      @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization,
      @Valid @RequestBody(required = false) DeleteAccountRequest request) {
    if (!authorization.startsWith(BEARER_PREFIX)) {
      throw new UnauthorizedException();
    }
    String accessToken = authorization.substring(BEARER_PREFIX.length());
    return ResponseEntity.ok(
        ApiResponse.success(accountDeletionService.deleteAccount(currentAccountId(), accessToken)));
  }

  private UUID currentAccountId() {
    UserContext context = UserContextHolder.get();
    if (context == null) {
      throw new UnauthorizedException();
    }
    return context.getUserId();
  }
}
