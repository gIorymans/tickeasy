package com.tickeasy.identity.service.impl;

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
import com.tickeasy.identity.ratelimit.RateLimited;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.service.AuthSessionService;
import com.tickeasy.identity.service.AuthSessionTokenService;
import com.tickeasy.identity.service.RefreshTokenService;
import com.tickeasy.identity.service.RegistrationService;
import io.jsonwebtoken.Claims;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

@Service
@RequiredArgsConstructor
public class AuthSessionServiceImpl implements AuthSessionService {

  private static final String BLACKLIST_PREFIX = "identity:auth:bl:";

  private final AccountRepository accountRepository;
  private final PasswordEncoder passwordEncoder;
  private final AuthSessionTokenService authSessionTokenService;
  private final RefreshTokenService refreshTokenService;
  private final JwtTokenProvider jwtTokenProvider;
  private final RedisService redisService;
  private final RegistrationService registrationService;

  @Override
  @RateLimited(name = "auth", key = "#request.email")
  public AuthSessionResponse login(CreateSessionRequest request) {
    String normalizedEmail = request.getEmail().trim().toLowerCase(Locale.ROOT);
    Account account = accountRepository.findByEmail(normalizedEmail).orElse(null);

    // No account yet (or a deleted one): the sign-up may still wait for its email OTP. Only the
    // password of that sign-up reveals it, so the answer does not tell strangers the email is
    // known.
    if (account == null || account.getStatus() == AccountStatus.DELETED) {
      throw new BusinessException(
          registrationService.matchesPendingRegistration(normalizedEmail, request.getPassword())
              ? ErrorCode.AUTH_EMAIL_NOT_VERIFIED
              : ErrorCode.AUTH_INVALID_CREDENTIALS);
    }

    if (!StringUtils.hasText(account.getPasswordHash())
        || !passwordEncoder.matches(request.getPassword(), account.getPasswordHash())) {
      throw new BusinessException(ErrorCode.AUTH_INVALID_CREDENTIALS);
    }

    if (account.getStatus() != AccountStatus.ACTIVE) {
      throw new BusinessException(ErrorCode.AUTH_ACCOUNT_LOCKED);
    }

    return authSessionTokenService.createSession(account);
  }

  @Override
  public LogoutSessionResponse logout(UUID accountId, String accessToken, String refreshToken) {
    Claims claims;
    try {
      claims = jwtTokenProvider.getClaimsFromToken(accessToken);
    } catch (Exception exception) {
      throw new UnauthorizedException();
    }

    if (!accountId.toString().equals(claims.getSubject())
        || !StringUtils.hasText(claims.getId())
        || claims.getExpiration() == null) {
      throw new UnauthorizedException();
    }

    long remainingSeconds =
        Math.max(
            1L,
            claims.getExpiration().toInstant().getEpochSecond() - Instant.now().getEpochSecond());
    redisService.setWithTTL(
        BLACKLIST_PREFIX + claims.getId(), "1", remainingSeconds, TimeUnit.SECONDS);

    if (StringUtils.hasText(refreshToken)) {
      refreshTokenService.revoke(accountId, refreshToken);
    } else {
      refreshTokenService.revokeAll(accountId);
    }

    return LogoutSessionResponse.builder().loggedOut(true).build();
  }
}
