package com.tickeasy.identity.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.UnauthorizedException;
import com.tickeasy.common.redis.service.RedisService;
import com.tickeasy.identity.config.JwtTokenProvider;
import com.tickeasy.identity.model.dto.request.CreateSessionRequest;
import com.tickeasy.identity.model.dto.response.AuthSessionResponse;
import com.tickeasy.identity.model.dto.response.LogoutSessionResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.service.impl.AuthSessionServiceImpl;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.lang.reflect.Proxy;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import javax.crypto.SecretKey;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

class AuthSessionServiceTest {

  private static final String SECRET = "tickeasy-test-jwt-secret-key-tickeasy-test-jwt-secret-key";
  private final SecretKey key = Keys.hmacShaKeyFor(SECRET.getBytes(StandardCharsets.UTF_8));

  private static class FakeRedisService extends RedisService {
    final Map<String, Object> storage = new HashMap<>();
    final Map<String, Long> expires = new HashMap<>();

    FakeRedisService() {
      super(null);
    }

    @Override
    public void setWithTTL(String key, Object value, long timeout, TimeUnit unit) {
      storage.put(key, value);
      expires.put(key, unit.toSeconds(timeout));
    }

    @Override
    public boolean exists(String key) {
      return storage.containsKey(key);
    }
  }

  private static class FakeRefreshTokenService implements RefreshTokenService {
    UUID lastRevokedAccountId;
    String lastRevokedToken;
    UUID lastRevokedAllAccountId;

    @Override
    public AuthSessionResponse refresh(String refreshToken) {
      return null;
    }

    @Override
    public void revoke(UUID accountId, String refreshToken) {
      this.lastRevokedAccountId = accountId;
      this.lastRevokedToken = refreshToken;
    }

    @Override
    public void revokeAll(UUID accountId) {
      this.lastRevokedAllAccountId = accountId;
    }
  }

  private static class FakeAuthSessionTokenService implements AuthSessionTokenService {
    Account capturedAccount;

    @Override
    public AuthSessionResponse createSession(Account account) {
      this.capturedAccount = account;
      return AuthSessionResponse.builder()
          .accessToken("access." + account.getId())
          .refreshToken("refresh." + account.getId())
          .expiresIn(900)
          .tokenType("Bearer")
          .build();
    }
  }

  private final Map<String, Account> accountsByEmail = new HashMap<>();
  private FakeRedisService redisService;
  private FakeRefreshTokenService refreshTokenService;
  private FakeAuthSessionTokenService authSessionTokenService;
  private JwtTokenProvider jwtTokenProvider;
  private PasswordEncoder passwordEncoder;
  private AuthSessionServiceImpl authSessionService;
  private RegistrationService registrationService;

  @BeforeEach
  void setUp() {
    accountsByEmail.clear();
    redisService = new FakeRedisService();
    refreshTokenService = new FakeRefreshTokenService();
    authSessionTokenService = new FakeAuthSessionTokenService();

    jwtTokenProvider = new JwtTokenProvider();
    ReflectionTestUtils.setField(jwtTokenProvider, "jwtSecret", SECRET);
    ReflectionTestUtils.setField(jwtTokenProvider, "jwtExpirationMs", 900_000L);
    ReflectionTestUtils.setField(jwtTokenProvider, "refreshExpirationMs", 604_800_000L);

    passwordEncoder =
        new PasswordEncoder() {
          @Override
          public String encode(CharSequence rawPassword) {
            return "enc:" + rawPassword;
          }

          @Override
          public boolean matches(CharSequence rawPassword, String encodedPassword) {
            return ("enc:" + rawPassword).equals(encodedPassword);
          }
        };

    AccountRepository accountRepository =
        (AccountRepository)
            Proxy.newProxyInstance(
                AccountRepository.class.getClassLoader(),
                new Class<?>[] {AccountRepository.class},
                (proxy, method, args) -> {
                  if ("findByEmail".equals(method.getName())) {
                    String email = (String) args[0];
                    return Optional.ofNullable(accountsByEmail.get(email));
                  }
                  return Optional.empty();
                });

    registrationService = Mockito.mock(RegistrationService.class);

    authSessionService =
        new AuthSessionServiceImpl(
            accountRepository,
            passwordEncoder,
            authSessionTokenService,
            refreshTokenService,
            jwtTokenProvider,
            redisService,
            registrationService);
  }

  @Test
  void login_validCredentials_returnsTokenPair() {
    Account account =
        Account.builder()
            .email("user@example.com")
            .passwordHash("enc:validPassword123")
            .status(AccountStatus.ACTIVE)
            .build();
    account.setId(UUID.randomUUID());
    accountsByEmail.put(account.getEmail(), account);

    CreateSessionRequest request = new CreateSessionRequest();
    request.setEmail(" User@Example.COM ");
    request.setPassword("validPassword123");

    AuthSessionResponse response = authSessionService.login(request);

    assertThat(response).isNotNull();
    assertThat(response.getAccessToken()).isEqualTo("access." + account.getId());
    assertThat(response.getRefreshToken()).isEqualTo("refresh." + account.getId());
    assertThat(authSessionTokenService.capturedAccount).isEqualTo(account);
  }

  @Test
  void login_wrongPassword_throwsInvalidCredentials() {
    Account account =
        Account.builder()
            .email("user@example.com")
            .passwordHash("enc:correctPass")
            .status(AccountStatus.ACTIVE)
            .build();
    account.setId(UUID.randomUUID());
    accountsByEmail.put(account.getEmail(), account);

    CreateSessionRequest request = new CreateSessionRequest();
    request.setEmail("user@example.com");
    request.setPassword("wrongPass");

    assertThatThrownBy(() -> authSessionService.login(request))
        .isInstanceOf(BusinessException.class)
        .matches(
            ex -> ((BusinessException) ex).getErrorCode() == ErrorCode.AUTH_INVALID_CREDENTIALS);
  }

  @Test
  void login_nonExistentAccount_throwsInvalidCredentials() {
    CreateSessionRequest request = new CreateSessionRequest();
    request.setEmail("nonexistent@example.com");
    request.setPassword("anyPassword");

    assertThatThrownBy(() -> authSessionService.login(request))
        .isInstanceOf(BusinessException.class)
        .matches(
            ex -> ((BusinessException) ex).getErrorCode() == ErrorCode.AUTH_INVALID_CREDENTIALS);
  }

  @Test
  void login_pendingRegistration_throwsEmailNotVerified() {
    Mockito.when(registrationService.matchesPendingRegistration("pending@example.com", "pass"))
        .thenReturn(true);

    CreateSessionRequest request = new CreateSessionRequest();
    request.setEmail(" Pending@Example.com ");
    request.setPassword("pass");

    assertThatThrownBy(() -> authSessionService.login(request))
        .isInstanceOf(BusinessException.class)
        .matches(
            ex -> ((BusinessException) ex).getErrorCode() == ErrorCode.AUTH_EMAIL_NOT_VERIFIED);
    assertThat(authSessionTokenService.capturedAccount).isNull();
  }

  @Test
  void login_deletedAccount_throwsInvalidCredentials() {
    Account account =
        Account.builder()
            .email("deleted@example.com")
            .passwordHash("enc:pass")
            .status(AccountStatus.DELETED)
            .build();
    account.setId(UUID.randomUUID());
    accountsByEmail.put(account.getEmail(), account);

    CreateSessionRequest request = new CreateSessionRequest();
    request.setEmail("deleted@example.com");
    request.setPassword("pass");

    assertThatThrownBy(() -> authSessionService.login(request))
        .isInstanceOf(BusinessException.class)
        .matches(
            ex -> ((BusinessException) ex).getErrorCode() == ErrorCode.AUTH_INVALID_CREDENTIALS);
  }

  @Test
  void login_lockedAccount_throwsAccountLocked() {
    Account account =
        Account.builder()
            .email("locked@example.com")
            .passwordHash("enc:pass")
            .status(AccountStatus.LOCKED)
            .build();
    account.setId(UUID.randomUUID());
    accountsByEmail.put(account.getEmail(), account);

    CreateSessionRequest request = new CreateSessionRequest();
    request.setEmail("locked@example.com");
    request.setPassword("pass");

    assertThatThrownBy(() -> authSessionService.login(request))
        .isInstanceOf(BusinessException.class)
        .matches(ex -> ((BusinessException) ex).getErrorCode() == ErrorCode.AUTH_ACCOUNT_LOCKED);
  }

  @Test
  void logout_validToken_blacklistsAndRevokesToken() {
    UUID accountId = UUID.randomUUID();
    String jti = UUID.randomUUID().toString();
    Instant expiresAt = Instant.now().plus(15, ChronoUnit.MINUTES);

    String token =
        Jwts.builder()
            .subject(accountId.toString())
            .id(jti)
            .expiration(Date.from(expiresAt))
            .signWith(key)
            .compact();

    LogoutSessionResponse response =
        authSessionService.logout(accountId, token, "refresh-token-123");

    assertThat(response.isLoggedOut()).isTrue();
    assertThat(redisService.exists("identity:auth:bl:" + jti)).isTrue();
    assertThat(refreshTokenService.lastRevokedAccountId).isEqualTo(accountId);
    assertThat(refreshTokenService.lastRevokedToken).isEqualTo("refresh-token-123");
  }

  @Test
  void logout_validTokenWithoutRefreshToken_revokesAll() {
    UUID accountId = UUID.randomUUID();
    String jti = UUID.randomUUID().toString();
    Instant expiresAt = Instant.now().plus(10, ChronoUnit.MINUTES);

    String token =
        Jwts.builder()
            .subject(accountId.toString())
            .id(jti)
            .expiration(Date.from(expiresAt))
            .signWith(key)
            .compact();

    LogoutSessionResponse response = authSessionService.logout(accountId, token, null);

    assertThat(response.isLoggedOut()).isTrue();
    assertThat(redisService.exists("identity:auth:bl:" + jti)).isTrue();
    assertThat(refreshTokenService.lastRevokedAllAccountId).isEqualTo(accountId);
  }

  @Test
  void logout_invalidTokenOrClaims_throwsUnauthorized() {
    UUID accountId = UUID.randomUUID();

    assertThatThrownBy(() -> authSessionService.logout(accountId, "invalid.token.here", "rt"))
        .isInstanceOf(UnauthorizedException.class);

    // Subject mismatch
    String token =
        Jwts.builder()
            .subject(UUID.randomUUID().toString())
            .id("jti-1")
            .expiration(Date.from(Instant.now().plus(10, ChronoUnit.MINUTES)))
            .signWith(key)
            .compact();

    assertThatThrownBy(() -> authSessionService.logout(accountId, token, "rt"))
        .isInstanceOf(UnauthorizedException.class);
  }
}
