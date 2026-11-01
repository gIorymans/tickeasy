package com.tickeasy.identity.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.redis.service.RedisService;
import com.tickeasy.identity.model.dto.RefreshTokenPayload;
import com.tickeasy.identity.model.dto.response.AuthSessionResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.security.HashUtils;
import com.tickeasy.identity.service.impl.RefreshTokenServiceImpl;
import java.lang.reflect.Proxy;
import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class RefreshTokenServiceTest {

  private static class FakeRedisService extends RedisService {
    final Map<String, Object> storage = new HashMap<>();
    final Map<String, Set<Object>> sets = new HashMap<>();

    FakeRedisService() {
      super(null);
    }

    @Override
    public Object get(String key) {
      return storage.get(key);
    }

    @Override
    public Object getAndDelete(String key) {
      return storage.remove(key);
    }

    @Override
    public void delete(String key) {
      storage.remove(key);
      sets.remove(key);
    }

    @Override
    public Long sRem(String key, Object... values) {
      Set<Object> set = sets.get(key);
      if (set == null) {
        return 0L;
      }
      long count = 0;
      for (Object val : values) {
        if (set.remove(val)) {
          count++;
        }
      }
      return count;
    }

    @Override
    public Set<Object> sMembers(String key) {
      Set<Object> set = sets.get(key);
      return set != null ? new HashSet<>(set) : Set.of();
    }
  }

  private static class FakeAuthSessionTokenService implements AuthSessionTokenService {
    Account capturedAccount;

    @Override
    public AuthSessionResponse createSession(Account account) {
      this.capturedAccount = account;
      return AuthSessionResponse.builder()
          .accessToken("access.new." + account.getId())
          .refreshToken("refresh.new." + account.getId())
          .expiresIn(900)
          .tokenType("Bearer")
          .build();
    }
  }

  private FakeRedisService redisService;
  private ObjectMapper objectMapper;
  private FakeAuthSessionTokenService authSessionTokenService;
  private final Map<UUID, Account> accountsById = new HashMap<>();
  private RefreshTokenServiceImpl refreshTokenService;

  @BeforeEach
  void setUp() {
    redisService = new FakeRedisService();
    objectMapper = new ObjectMapper();
    authSessionTokenService = new FakeAuthSessionTokenService();
    accountsById.clear();

    AccountRepository accountRepository =
        (AccountRepository)
            Proxy.newProxyInstance(
                AccountRepository.class.getClassLoader(),
                new Class<?>[] {AccountRepository.class},
                (proxy, method, args) -> {
                  if ("findById".equals(method.getName())) {
                    UUID id = (UUID) args[0];
                    return Optional.ofNullable(accountsById.get(id));
                  }
                  return Optional.empty();
                });

    refreshTokenService =
        new RefreshTokenServiceImpl(
            redisService, objectMapper, accountRepository, authSessionTokenService);
  }

  @Test
  void refresh_validToken_rotatesAndReturnsNewTokenPair() throws Exception {
    UUID accountId = UUID.randomUUID();
    Account account =
        Account.builder().email("user@example.com").status(AccountStatus.ACTIVE).build();
    account.setId(accountId);
    accountsById.put(accountId, account);

    String rawToken = "valid-refresh-token-1";
    String tokenHash = HashUtils.sha256(rawToken);

    RefreshTokenPayload payload =
        RefreshTokenPayload.builder()
            .accountId(accountId)
            .email("user@example.com")
            .jti(UUID.randomUUID().toString())
            .issuedAt(Instant.now().toString())
            .build();

    redisService.storage.put(
        "identity:auth:rt:" + tokenHash, objectMapper.writeValueAsString(payload));
    redisService
        .sets
        .computeIfAbsent("identity:auth:user-rts:" + accountId, k -> new HashSet<>())
        .add(tokenHash);

    AuthSessionResponse response = refreshTokenService.refresh(rawToken);

    assertThat(response).isNotNull();
    assertThat(response.getAccessToken()).isEqualTo("access.new." + accountId);
    assertThat(response.getRefreshToken()).isEqualTo("refresh.new." + accountId);

    // Old token should be deleted from redis and user set
    assertThat(redisService.storage.containsKey("identity:auth:rt:" + tokenHash)).isFalse();
    assertThat(redisService.sets.get("identity:auth:user-rts:" + accountId))
        .doesNotContain(tokenHash);
    assertThat(authSessionTokenService.capturedAccount).isEqualTo(account);
  }

  @Test
  void refresh_reusedOldToken_throwsUnauthorized() {
    String rawToken = "already-used-or-unknown-token";

    assertThatThrownBy(() -> refreshTokenService.refresh(rawToken))
        .isInstanceOf(BusinessException.class)
        .matches(
            ex -> ((BusinessException) ex).getErrorCode() == ErrorCode.AUTH_REFRESH_TOKEN_INVALID);
  }

  @Test
  void refresh_revokedTokenAfterLogoutOrPasswordChange_throwsUnauthorized() {
    String rawToken = "revoked-token";
    // Token was removed from Redis
    String tokenHash = HashUtils.sha256(rawToken);
    redisService.storage.remove("identity:auth:rt:" + tokenHash);

    assertThatThrownBy(() -> refreshTokenService.refresh(rawToken))
        .isInstanceOf(BusinessException.class)
        .matches(
            ex -> ((BusinessException) ex).getErrorCode() == ErrorCode.AUTH_REFRESH_TOKEN_INVALID);
  }

  @Test
  void refresh_lockedAccount_throwsAccountLockedAndRevokesAll() throws Exception {
    UUID accountId = UUID.randomUUID();
    Account account =
        Account.builder().email("locked@example.com").status(AccountStatus.LOCKED).build();
    account.setId(accountId);
    accountsById.put(accountId, account);

    String rawToken = "valid-token-locked-user";
    String tokenHash = HashUtils.sha256(rawToken);

    RefreshTokenPayload payload =
        RefreshTokenPayload.builder()
            .accountId(accountId)
            .email("locked@example.com")
            .jti("jti-lock")
            .issuedAt(Instant.now().toString())
            .build();

    redisService.storage.put(
        "identity:auth:rt:" + tokenHash, objectMapper.writeValueAsString(payload));
    redisService
        .sets
        .computeIfAbsent("identity:auth:user-rts:" + accountId, k -> new HashSet<>())
        .add(tokenHash);

    assertThatThrownBy(() -> refreshTokenService.refresh(rawToken))
        .isInstanceOf(BusinessException.class)
        .matches(ex -> ((BusinessException) ex).getErrorCode() == ErrorCode.AUTH_ACCOUNT_LOCKED);

    // Should revoke all tokens for this account
    assertThat(redisService.sets.containsKey("identity:auth:user-rts:" + accountId)).isFalse();
  }

  @Test
  void refresh_accountNotFound_throwsUnauthorizedAndRevokesAll() throws Exception {
    UUID accountId = UUID.randomUUID();
    // Account not put in accountsById

    String rawToken = "valid-token-missing-user";
    String tokenHash = HashUtils.sha256(rawToken);

    RefreshTokenPayload payload =
        RefreshTokenPayload.builder()
            .accountId(accountId)
            .email("missing@example.com")
            .jti("jti-missing")
            .issuedAt(Instant.now().toString())
            .build();

    redisService.storage.put(
        "identity:auth:rt:" + tokenHash, objectMapper.writeValueAsString(payload));
    redisService
        .sets
        .computeIfAbsent("identity:auth:user-rts:" + accountId, k -> new HashSet<>())
        .add(tokenHash);

    assertThatThrownBy(() -> refreshTokenService.refresh(rawToken))
        .isInstanceOf(BusinessException.class)
        .matches(
            ex -> ((BusinessException) ex).getErrorCode() == ErrorCode.AUTH_REFRESH_TOKEN_INVALID);

    assertThat(redisService.sets.containsKey("identity:auth:user-rts:" + accountId)).isFalse();
  }

  @Test
  void revoke_validToken_removesFromRedisAndUserSet() throws Exception {
    UUID accountId = UUID.randomUUID();
    String rawToken = "token-to-revoke";
    String tokenHash = HashUtils.sha256(rawToken);

    RefreshTokenPayload payload =
        RefreshTokenPayload.builder().accountId(accountId).email("user@example.com").build();

    redisService.storage.put(
        "identity:auth:rt:" + tokenHash, objectMapper.writeValueAsString(payload));
    redisService
        .sets
        .computeIfAbsent("identity:auth:user-rts:" + accountId, k -> new HashSet<>())
        .add(tokenHash);

    refreshTokenService.revoke(accountId, rawToken);

    assertThat(redisService.storage.containsKey("identity:auth:rt:" + tokenHash)).isFalse();
    assertThat(redisService.sets.get("identity:auth:user-rts:" + accountId))
        .doesNotContain(tokenHash);
  }

  @Test
  void revoke_tokenOfDifferentUser_doesNotDelete() throws Exception {
    UUID accountId = UUID.randomUUID();
    UUID otherAccountId = UUID.randomUUID();
    String rawToken = "other-user-token";
    String tokenHash = HashUtils.sha256(rawToken);

    RefreshTokenPayload payload =
        RefreshTokenPayload.builder().accountId(otherAccountId).email("other@example.com").build();

    redisService.storage.put(
        "identity:auth:rt:" + tokenHash, objectMapper.writeValueAsString(payload));
    redisService
        .sets
        .computeIfAbsent("identity:auth:user-rts:" + otherAccountId, k -> new HashSet<>())
        .add(tokenHash);

    refreshTokenService.revoke(accountId, rawToken);

    // Must NOT delete token of another user
    assertThat(redisService.storage.containsKey("identity:auth:rt:" + tokenHash)).isTrue();
  }

  @Test
  void revokeAll_removesAllTokensAndUserSet() throws Exception {
    UUID accountId = UUID.randomUUID();
    String token1Hash = HashUtils.sha256("token1");
    String token2Hash = HashUtils.sha256("token2");

    redisService.storage.put("identity:auth:rt:" + token1Hash, "dummy");
    redisService.storage.put("identity:auth:rt:" + token2Hash, "dummy");
    redisService
        .sets
        .computeIfAbsent("identity:auth:user-rts:" + accountId, k -> new HashSet<>())
        .addAll(Set.of(token1Hash, token2Hash));

    refreshTokenService.revokeAll(accountId);

    assertThat(redisService.storage.containsKey("identity:auth:rt:" + token1Hash)).isFalse();
    assertThat(redisService.storage.containsKey("identity:auth:rt:" + token2Hash)).isFalse();
    assertThat(redisService.sets.containsKey("identity:auth:user-rts:" + accountId)).isFalse();
  }
}
