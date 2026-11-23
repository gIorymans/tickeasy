package com.tickeasy.identity.controller;

import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.identity.model.dto.request.GoogleOAuthExchangeRequest;
import com.tickeasy.identity.model.dto.response.GoogleAuthorizationResponse;
import com.tickeasy.identity.model.dto.response.GoogleOAuthExchangeResponse;
import com.tickeasy.identity.service.GoogleOAuthService;
import jakarta.validation.Valid;
import java.net.URI;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Validated
@RestController
@RequestMapping("/api/v1/oauth/google")
@RequiredArgsConstructor
public class GoogleOAuthController {

  private final GoogleOAuthService googleOAuthService;

  /** Returns the Google authorization URL and its single-use CSRF state. */
  @GetMapping("/authorization")
  public ResponseEntity<ApiResponse<GoogleAuthorizationResponse>> authorization(
      @RequestParam(required = false) String redirectUri,
      @RequestParam(required = false) String returnUrl) {
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(ApiResponse.success(googleOAuthService.createAuthorization(redirectUri, returnUrl)));
  }

  /**
   * Exchanges the Google code and redirects the browser with a short-lived handoff code. Google
   * sends {@code error} instead of {@code code} when the user cancels, so every parameter is
   * optional and failures also end in a redirect to the web app.
   */
  @GetMapping("/callback")
  public ResponseEntity<Void> callback(
      @RequestParam(required = false) String code,
      @RequestParam(required = false) String state,
      @RequestParam(required = false) String error) {
    URI redirectUri = googleOAuthService.handleCallback(code, state, error);
    return ResponseEntity.status(HttpStatus.FOUND)
        .cacheControl(CacheControl.noStore())
        .header("Referrer-Policy", "no-referrer")
        .location(redirectUri)
        .build();
  }

  /** Exchanges one handoff code for a Tickeasy session exactly once. */
  @PostMapping("/exchange")
  public ResponseEntity<ApiResponse<GoogleOAuthExchangeResponse>> exchange(
      @Valid @RequestBody GoogleOAuthExchangeRequest request) {
    return ResponseEntity.ok(ApiResponse.success(googleOAuthService.exchange(request.getCode())));
  }
}
