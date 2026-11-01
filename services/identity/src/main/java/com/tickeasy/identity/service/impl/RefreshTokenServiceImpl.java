package com.tickeasy.identity.service.impl;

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
import com.tickeasy.identity.service.AuthSessionTokenService;
import com.tickeasy.identity.service.RefreshTokenService;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Slf4j
@Service
@RequiredArgsConstructor
public class RefreshTokenServiceImpl implements RefreshTokenService {

  private static final String RT_PREFIX = "identity:auth:rt:";
  private static final String USER_RTS_PREFIX = "identity:auth:user-rts:";

  private final RedisService redisService;
  private final ObjectMapper objectMapper;
  private final AccountRepository accountRepository;
  private final AuthSessionTokenService authSessionTokenService;

  @Override
  public AuthSessionResponse refresh(String refreshToken) {
    String tokenHash = HashUtils.sha256(refreshToken);
    Object storedPayload = redisService.getAndDelete(RT_PREFIX + tokenHash);
    if (storedPayload == null) {
      throw new BusinessException(ErrorCode.AUTH_REFRESH_TOKEN_INVALID);
    }

    RefreshTokenPayload payload = deserialize(storedPayload);
    redisService.sRem(USER_RTS_PREFIX + payload.getAccountId(), tokenHash);

    Account account = accountRepository.findById(payload.getAccountId()).orElse(null);
    if (account == null) {
      revokeAll(payload.getAccountId());
      throw new BusinessException(ErrorCode.AUTH_REFRESH_TOKEN_INVALID);
    }
    if (account.getStatus() != AccountStatus.ACTIVE) {
      revokeAll(account.getId());
      throw new BusinessException(ErrorCode.AUTH_ACCOUNT_LOCKED);
    }

    return authSessionTokenService.createSession(account);
  }

  @Override
  public void revoke(UUID accountId, String refreshToken) {
    String tokenHash = HashUtils.sha256(refreshToken);
    String tokenKey = RT_PREFIX + tokenHash;
    Object storedPayload = redisService.get(tokenKey);
    if (storedPayload == null) {
      return;
    }

    RefreshTokenPayload payload;
    try {
      payload = deserialize(storedPayload);
    } catch (BusinessException exception) {
      redisService.delete(tokenKey);
      return;
    }

    if (!accountId.equals(payload.getAccountId())) {
      return;
    }

    redisService.delete(tokenKey);
    redisService.sRem(USER_RTS_PREFIX + accountId, tokenHash);
  }

  @Override
  public void revokeAll(UUID accountId) {
    String userTokensKey = USER_RTS_PREFIX + accountId;
    Set<Object> tokenHashes = redisService.sMembers(userTokensKey);
    if (tokenHashes != null) {
      tokenHashes.forEach(tokenHash -> redisService.delete(RT_PREFIX + tokenHash));
    }
    redisService.delete(userTokensKey);
  }

  private RefreshTokenPayload deserialize(Object storedPayload) {
    try {
      if (storedPayload instanceof String json) {
        return objectMapper.readValue(json, RefreshTokenPayload.class);
      }
      return objectMapper.convertValue(storedPayload, RefreshTokenPayload.class);
    } catch (Exception exception) {
      log.warn("Stored refresh token payload is invalid");
      throw new BusinessException(ErrorCode.AUTH_REFRESH_TOKEN_INVALID);
    }
  }
}
