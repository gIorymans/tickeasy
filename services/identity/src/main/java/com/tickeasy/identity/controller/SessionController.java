package com.tickeasy.identity.controller;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.exception.UnauthorizedException;
import com.tickeasy.identity.model.dto.request.CreateSessionRequest;
import com.tickeasy.identity.model.dto.request.LogoutSessionRequest;
import com.tickeasy.identity.model.dto.request.RefreshSessionRequest;
import com.tickeasy.identity.model.dto.response.AuthSessionResponse;
import com.tickeasy.identity.model.dto.response.LogoutSessionResponse;
import com.tickeasy.identity.service.AuthSessionService;
import com.tickeasy.identity.service.RefreshTokenService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/sessions")
@RequiredArgsConstructor
public class SessionController {

  private static final String BEARER_PREFIX = "Bearer ";

  private final AuthSessionService authSessionService;
  private final RefreshTokenService refreshTokenService;

  /** Creates an authenticated session from email credentials. */
  @PostMapping
  public ResponseEntity<ApiResponse<AuthSessionResponse>> createSession(
      @Valid @RequestBody CreateSessionRequest request) {
    return ResponseEntity.ok(ApiResponse.success(authSessionService.login(request)));
  }

  /** Rotates the supplied refresh token and returns a replacement session. */
  @PostMapping("/current/refresh")
  public ResponseEntity<ApiResponse<AuthSessionResponse>> refreshSession(
      @Valid @RequestBody RefreshSessionRequest request) {
    return ResponseEntity.ok(
        ApiResponse.success(refreshTokenService.refresh(request.getRefreshToken())));
  }

  /** Revokes the current access token and one or all account refresh tokens. */
  @DeleteMapping("/current")
  public ResponseEntity<ApiResponse<LogoutSessionResponse>> logout(
      @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization,
      @Valid @RequestBody(required = false) LogoutSessionRequest request) {
    UserContext userContext = UserContextHolder.get();
    if (userContext == null || !authorization.startsWith(BEARER_PREFIX)) {
      throw new UnauthorizedException();
    }

    String accessToken = authorization.substring(BEARER_PREFIX.length());
    String refreshToken = request == null ? null : request.getRefreshToken();
    LogoutSessionResponse response =
        authSessionService.logout(userContext.getUserId(), accessToken, refreshToken);
    return ResponseEntity.ok(ApiResponse.success(response));
  }
}
