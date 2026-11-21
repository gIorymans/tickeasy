package com.tickeasy.identity.it;

import static org.assertj.core.api.Assertions.assertThat;

import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.redis.service.RedisService;
import com.tickeasy.identity.model.dto.request.CreateSessionRequest;
import com.tickeasy.identity.model.dto.response.AuthSessionResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.repository.AccountRepository;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;

class LoginRateLimitRedisIT extends BaseIdentityIntegrationTest {

  @Autowired private TestRestTemplate restTemplate;
  @Autowired private AccountRepository accountRepository;
  @Autowired private PasswordEncoder passwordEncoder;
  @Autowired private RedisService redisService;

  @Test
  @DisplayName(
      "Rate Limit Đăng nhập Redis: 5 lần sai -> 429 AUTH_LOGIN_RATE_LIMITED + kiểm tra Redis lock key")
  void loginRateLimit_exceedsMaxFailures_locksAccountInRedis() {
    String email = "rate-limit-" + UUID.randomUUID() + "@example.com";
    String correctPassword = "CorrectPassword123!";

    Account account =
        Account.builder()
            .email(email)
            .passwordHash(passwordEncoder.encode(correctPassword))
            .fullName("Rate Limit User")
            .displayName("RL User")
            .status(AccountStatus.ACTIVE)
            .build();
    // The id is generated on insert; setting it upfront would make save() merge a missing row.
    UUID accountId = accountRepository.save(account).getId();

    // Dọn dẹp key Redis phòng khi test lặp lại
    redisService.delete("identity:auth:fail:" + email);
    redisService.delete("identity:auth:lock:" + email);

    CreateSessionRequest wrongRequest = new CreateSessionRequest();
    wrongRequest.setEmail(email);
    wrongRequest.setPassword("WrongPassword!");

    // 4 lần đầu tiên sai mật khẩu -> 401 AUTH_INVALID_CREDENTIALS
    for (int i = 1; i <= 4; i++) {
      ResponseEntity<ApiResponse<AuthSessionResponse>> response =
          restTemplate.exchange(
              "/api/v1/sessions",
              HttpMethod.POST,
              new HttpEntity<>(wrongRequest),
              new ParameterizedTypeReference<>() {});

      assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
      assertThat(response.getBody()).isNotNull();
      assertThat(response.getBody().isSuccess()).isFalse();
      assertThat(response.getBody().getCode()).isEqualTo("AUTH_INVALID_CREDENTIALS");
    }

    // Lần thứ 5 sai mật khẩu -> vượt ngưỡng -> trả 429 Too Many Requests
    ResponseEntity<ApiResponse<AuthSessionResponse>> fifthResponse =
        restTemplate.exchange(
            "/api/v1/sessions",
            HttpMethod.POST,
            new HttpEntity<>(wrongRequest),
            new ParameterizedTypeReference<>() {});

    assertThat(fifthResponse.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
    assertThat(fifthResponse.getBody()).isNotNull();
    assertThat(fifthResponse.getBody().isSuccess()).isFalse();
    assertThat(fifthResponse.getBody().getStatus()).isEqualTo(429);
    assertThat(fifthResponse.getBody().getCode()).isEqualTo("AUTH_LOGIN_RATE_LIMITED");

    // Kiểm tra trực tiếp trên Redis thật có key lock với TTL > 0
    String lockKey = "identity:auth:lock:" + email;
    assertThat(redisService.exists(lockKey)).isTrue();
    assertThat(redisService.getExpire(lockKey)).isGreaterThan(0L);

    // Lần thứ 6 gửi mật khẩu ĐÚNG khi đang bị lock -> vẫn bị chặn 429
    CreateSessionRequest correctRequest = new CreateSessionRequest();
    correctRequest.setEmail(email);
    correctRequest.setPassword(correctPassword);

    ResponseEntity<ApiResponse<AuthSessionResponse>> lockedResponse =
        restTemplate.exchange(
            "/api/v1/sessions",
            HttpMethod.POST,
            new HttpEntity<>(correctRequest),
            new ParameterizedTypeReference<>() {});

    assertThat(lockedResponse.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
    assertThat(lockedResponse.getBody()).isNotNull();
    assertThat(lockedResponse.getBody().isSuccess()).isFalse();
    assertThat(lockedResponse.getBody().getCode()).isEqualTo("AUTH_LOGIN_RATE_LIMITED");
  }
}
