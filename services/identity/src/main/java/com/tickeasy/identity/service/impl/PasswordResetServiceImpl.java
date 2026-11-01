package com.tickeasy.identity.service.impl;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.redis.service.RedisService;
import com.tickeasy.identity.model.dto.PasswordResetChallenge;
import com.tickeasy.identity.model.dto.request.PasswordResetConfirmRequest;
import com.tickeasy.identity.model.dto.request.PasswordResetRequest;
import com.tickeasy.identity.model.dto.response.PasswordResetConfirmResponse;
import com.tickeasy.identity.model.dto.response.PasswordResetResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.model.enums.OtpPurpose;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.security.HashUtils;
import com.tickeasy.identity.service.OtpSender;
import com.tickeasy.identity.service.PasswordResetService;
import com.tickeasy.identity.service.RefreshTokenService;
import java.security.SecureRandom;
import java.util.Locale;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

@Slf4j
@Service
@RequiredArgsConstructor
public class PasswordResetServiceImpl implements PasswordResetService {

  private static final String RESET_PREFIX = "identity:pwd-reset:";
  private static final int OTP_EXPIRY_SECONDS = 600;
  private static final int MAX_OTP_ATTEMPTS = 5;
  private static final String GENERIC_RESPONSE =
      "If the email is registered, a reset code has been sent";

  private final AccountRepository accountRepository;
  private final PasswordEncoder passwordEncoder;
  private final RedisService redisService;
  private final OtpSender otpSender;
  private final RefreshTokenService refreshTokenService;
  private final ObjectMapper objectMapper;

  private final SecureRandom secureRandom = new SecureRandom();

  @Value("${tickeasy.auth.otp.fixed-code:}")
  private String fixedOtpCode;

  @Override
  @Transactional
  public PasswordResetResponse requestReset(PasswordResetRequest request) {
    String email = normalizeEmail(request.getEmail());
    Account account = accountRepository.findByEmail(email).orElse(null);
    if (account != null && account.getStatus() == AccountStatus.ACTIVE) {
      String otp = generateOtpCode();
      saveChallenge(
          email, new PasswordResetChallenge(HashUtils.sha256(otp), 0), OTP_EXPIRY_SECONDS);
      otpSender.sendOtp(email, OtpPurpose.PASSWORD_RESET, otp, OTP_EXPIRY_SECONDS);
    }

    return PasswordResetResponse.builder().message(GENERIC_RESPONSE).build();
  }

  @Override
  @Transactional
  public PasswordResetConfirmResponse confirmReset(PasswordResetConfirmRequest request) {
    String email = normalizeEmail(request.getEmail());
    String resetKey = RESET_PREFIX + email;
    Long remainingTtl = redisService.getExpire(resetKey);
    Object rawChallenge = redisService.getAndDelete(resetKey);
    if (rawChallenge == null) {
      throw new BusinessException(ErrorCode.AUTH_OTP_INVALID_OR_EXPIRED);
    }

    PasswordResetChallenge challenge = deserializeChallenge(rawChallenge);
    if (challenge.getAttempts() >= MAX_OTP_ATTEMPTS) {
      throw new BusinessException(ErrorCode.AUTH_OTP_MAX_ATTEMPTS);
    }

    if (!HashUtils.sha256(request.getOtp()).equalsIgnoreCase(challenge.getOtpHash())) {
      int attempts = challenge.getAttempts() + 1;
      if (attempts >= MAX_OTP_ATTEMPTS) {
        throw new BusinessException(ErrorCode.AUTH_OTP_MAX_ATTEMPTS);
      }

      challenge.setAttempts(attempts);
      long ttl = remainingTtl != null && remainingTtl > 0 ? remainingTtl : OTP_EXPIRY_SECONDS;
      saveChallenge(email, challenge, ttl);
      throw new BusinessException(ErrorCode.AUTH_OTP_INVALID_OR_EXPIRED);
    }

    Account account =
        accountRepository
            .findByEmail(email)
            .filter(candidate -> candidate.getStatus() == AccountStatus.ACTIVE)
            .orElseThrow(() -> new BusinessException(ErrorCode.AUTH_OTP_INVALID_OR_EXPIRED));
    account.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
    accountRepository.save(account);
    refreshTokenService.revokeAll(account.getId());

    return PasswordResetConfirmResponse.builder().passwordReset(true).build();
  }

  private String normalizeEmail(String email) {
    return email.trim().toLowerCase(Locale.ROOT);
  }

  private String generateOtpCode() {
    if (StringUtils.hasText(fixedOtpCode)) {
      return fixedOtpCode;
    }
    return String.format("%06d", secureRandom.nextInt(1_000_000));
  }

  private void saveChallenge(String email, PasswordResetChallenge challenge, long ttlSeconds) {
    try {
      redisService.setWithTTL(
          RESET_PREFIX + email,
          objectMapper.writeValueAsString(challenge),
          ttlSeconds,
          TimeUnit.SECONDS);
    } catch (JsonProcessingException exception) {
      log.error("Failed to serialize password reset challenge");
      throw new BusinessException(ErrorCode.INTERNAL_ERROR);
    }
  }

  private PasswordResetChallenge deserializeChallenge(Object rawChallenge) {
    try {
      if (rawChallenge instanceof String json) {
        return objectMapper.readValue(json, PasswordResetChallenge.class);
      }
      return objectMapper.convertValue(rawChallenge, PasswordResetChallenge.class);
    } catch (Exception exception) {
      log.error("Failed to deserialize password reset challenge");
      throw new BusinessException(ErrorCode.INTERNAL_ERROR);
    }
  }
}
