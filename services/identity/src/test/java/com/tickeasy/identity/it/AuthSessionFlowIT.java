package com.tickeasy.identity.it;

import static org.assertj.core.api.Assertions.assertThat;

import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.redis.service.RedisService;
import com.tickeasy.identity.config.JwtTokenProvider;
import com.tickeasy.identity.model.dto.request.CreateSessionRequest;
import com.tickeasy.identity.model.dto.request.LogoutSessionRequest;
import com.tickeasy.identity.model.dto.request.RefreshSessionRequest;
import com.tickeasy.identity.model.dto.response.AccountResponse;
import com.tickeasy.identity.model.dto.response.AuthSessionResponse;
import com.tickeasy.identity.model.dto.response.LogoutSessionResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.repository.AccountRepository;
import io.jsonwebtoken.Claims;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;

class AuthSessionFlowIT extends BaseIdentityIntegrationTest {

  @Autowired private TestRestTemplate restTemplate;
  @Autowired private AccountRepository accountRepository;
  @Autowired private PasswordEncoder passwordEncoder;
  @Autowired private RedisService redisService;
  @Autowired private JwtTokenProvider jwtTokenProvider;

  @Test
  @DisplayName(
      "Luồng Auth E2E: Đăng nhập -> Gọi me -> Refresh token -> Xoay token -> Đăng xuất và blacklist")
  void authSessionFlow_endToEnd() {
    String email = "it-flow-" + UUID.randomUUID() + "@example.com";
    String password = "StrongPassword123!";

    Account account =
        Account.builder()
            .email(email)
            .passwordHash(passwordEncoder.encode(password))
            .fullName("Integration Test User")
            .displayName("IT User")
            .status(AccountStatus.ACTIVE)
            .build();
    // The id is generated on insert; setting it upfront would make save() merge a missing row.
    UUID accountId = accountRepository.save(account).getId();

    // 1. Đăng nhập qua POST /api/v1/sessions
    CreateSessionRequest loginRequest = new CreateSessionRequest();
    loginRequest.setEmail(email);
    loginRequest.setPassword(password);

    ResponseEntity<ApiResponse<AuthSessionResponse>> loginResponse =
        restTemplate.exchange(
            "/api/v1/sessions",
            HttpMethod.POST,
            new HttpEntity<>(loginRequest),
            new ParameterizedTypeReference<>() {});

    assertThat(loginResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
    assertThat(loginResponse.getBody()).isNotNull();
    assertThat(loginResponse.getBody().isSuccess()).isTrue();

    AuthSessionResponse session1 = loginResponse.getBody().getData();
    assertThat(session1.getAccessToken()).isNotBlank();
    assertThat(session1.getRefreshToken()).isNotBlank();

    String accessToken1 = session1.getAccessToken();
    String refreshToken1 = session1.getRefreshToken();

    // 2. Dùng accessToken1 gọi GET /api/v1/accounts/me
    HttpHeaders headers1 = new HttpHeaders();
    headers1.setBearerAuth(accessToken1);
    headers1.set("X-User-Id", accountId.toString());
    headers1.set("X-User-Role", "USER");

    ResponseEntity<ApiResponse<AccountResponse>> meResponse1 =
        restTemplate.exchange(
            "/api/v1/accounts/me",
            HttpMethod.GET,
            new HttpEntity<>(headers1),
            new ParameterizedTypeReference<>() {});

    assertThat(meResponse1.getStatusCode()).isEqualTo(HttpStatus.OK);
    assertThat(meResponse1.getBody()).isNotNull();
    assertThat(meResponse1.getBody().getData().getEmail()).isEqualTo(email);
    assertThat(meResponse1.getBody().getData().getId()).isEqualTo(accountId);

    // 3. Gọi POST /api/v1/sessions/current/refresh với refreshToken1
    RefreshSessionRequest refreshRequest = new RefreshSessionRequest();
    refreshRequest.setRefreshToken(refreshToken1);

    ResponseEntity<ApiResponse<AuthSessionResponse>> refreshResponse =
        restTemplate.exchange(
            "/api/v1/sessions/current/refresh",
            HttpMethod.POST,
            new HttpEntity<>(refreshRequest),
            new ParameterizedTypeReference<>() {});

    assertThat(refreshResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
    assertThat(refreshResponse.getBody()).isNotNull();
    AuthSessionResponse session2 = refreshResponse.getBody().getData();
    assertThat(session2.getAccessToken()).isNotBlank();
    assertThat(session2.getRefreshToken()).isNotBlank();

    String accessToken2 = session2.getAccessToken();
    String refreshToken2 = session2.getRefreshToken();

    // Dùng lại refreshToken1 cũ -> phải bị từ chối 400/401 AUTH_REFRESH_TOKEN_INVALID
    ResponseEntity<ApiResponse<AuthSessionResponse>> reuseResponse =
        restTemplate.exchange(
            "/api/v1/sessions/current/refresh",
            HttpMethod.POST,
            new HttpEntity<>(refreshRequest),
            new ParameterizedTypeReference<>() {});

    assertThat(reuseResponse.getBody()).isNotNull();
    assertThat(reuseResponse.getBody().isSuccess()).isFalse();
    assertThat(reuseResponse.getBody().getCode()).isEqualTo("AUTH_REFRESH_TOKEN_INVALID");

    // 4. Dùng accessToken2 gọi DELETE /api/v1/sessions/current (đăng xuất)
    HttpHeaders logoutHeaders = new HttpHeaders();
    logoutHeaders.setBearerAuth(accessToken2);
    logoutHeaders.set("X-User-Id", accountId.toString());
    logoutHeaders.set("X-User-Role", "USER");

    LogoutSessionRequest logoutRequest = new LogoutSessionRequest();
    logoutRequest.setRefreshToken(refreshToken2);

    ResponseEntity<ApiResponse<LogoutSessionResponse>> logoutResponse =
        restTemplate.exchange(
            "/api/v1/sessions/current",
            HttpMethod.DELETE,
            new HttpEntity<>(logoutRequest, logoutHeaders),
            new ParameterizedTypeReference<>() {});

    assertThat(logoutResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
    assertThat(logoutResponse.getBody()).isNotNull();
    assertThat(logoutResponse.getBody().getData().isLoggedOut()).isTrue();

    // 5. Kiểm tra Redis Blacklist: JTI của accessToken2 phải có trong blacklist
    Claims claims2 = jwtTokenProvider.getClaimsFromToken(accessToken2);
    String jti2 = claims2.getId();
    assertThat(redisService.exists("identity:auth:bl:" + jti2)).isTrue();
  }
}
