package com.tickeasy.identity.service.impl;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ResourceNotFoundException;
import com.tickeasy.common.redis.service.RedisService;
import com.tickeasy.identity.model.dto.StepUpChallenge;
import com.tickeasy.identity.model.dto.StepUpVerificationToken;
import com.tickeasy.identity.model.dto.request.ConfirmStepUpVerificationRequest;
import com.tickeasy.identity.model.dto.request.CreateStepUpVerificationRequest;
import com.tickeasy.identity.model.dto.response.StepUpConfirmationResponse;
import com.tickeasy.identity.model.dto.response.StepUpVerificationResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.enums.OtpPurpose;
import com.tickeasy.identity.model.enums.StepUpAction;
import com.tickeasy.identity.model.enums.VerificationChannel;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.security.HashUtils;
import com.tickeasy.identity.service.OtpSender;
import com.tickeasy.identity.service.StepUpVerificationService;
import java.security.SecureRandom;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

@Slf4j
@Service
@RequiredArgsConstructor
public class StepUpVerificationServiceImpl implements StepUpVerificationService {

  private static final String CHALLENGE_PREFIX = "identity:stepup:challenge:";
  private static final String TOKEN_PREFIX = "identity:stepup:token:";
  private static final int CHALLENGE_EXPIRY_SECONDS = 300;
  private static final int TOKEN_EXPIRY_SECONDS = 600;
  private static final int MAX_OTP_ATTEMPTS = 5;

  private final AccountRepository accountRepository;
  private final RedisService redisService;
  private final OtpSender otpSender;
  private final ObjectMapper objectMapper;

  private final SecureRandom secureRandom = new SecureRandom();

  @Value("${tickeasy.auth.otp.fixed-code:}")
  private String fixedOtpCode;

  @Override
  public StepUpVerificationResponse createChallenge(
      UUID accountId, CreateStepUpVerificationRequest request) {
    Account account = requireAccount(accountId);
    String verificationId = UUID.randomUUID().toString();
    String otp = generateOtpCode();
    StepUpChallenge challenge =
        StepUpChallenge.builder()
            .accountId(accountId)
            .action(request.getAction())
            .otpHash(HashUtils.sha256(otp))
            .attempts(0)
            .build();

    saveValue(CHALLENGE_PREFIX + verificationId, challenge, CHALLENGE_EXPIRY_SECONDS);
    try {
      otpSender.sendOtp(account.getEmail(), OtpPurpose.STEP_UP, otp, CHALLENGE_EXPIRY_SECONDS);
    } catch (RuntimeException exception) {
      redisService.delete(CHALLENGE_PREFIX + verificationId);
      throw exception;
    }

    return StepUpVerificationResponse.builder()
        .verificationId(verificationId)
        .channel(VerificationChannel.EMAIL)
        .action(request.getAction())
        .expiresInSeconds(CHALLENGE_EXPIRY_SECONDS)
        .build();
  }

  @Override
  public StepUpConfirmationResponse confirmChallenge(
      UUID accountId, UUID verificationId, ConfirmStepUpVerificationRequest request) {
    String challengeKey = CHALLENGE_PREFIX + verificationId;
    Long remainingTtl = redisService.getExpire(challengeKey);
    Object rawChallenge = redisService.getAndDelete(challengeKey);
    if (rawChallenge == null) {
      throw invalidOtp();
    }

    StepUpChallenge challenge = deserialize(rawChallenge, StepUpChallenge.class);
    if (!accountId.equals(challenge.getAccountId())) {
      throw invalidOtp();
    }
    if (challenge.getAttempts() >= MAX_OTP_ATTEMPTS) {
      throw new BusinessException(ErrorCode.AUTH_OTP_MAX_ATTEMPTS);
    }

    if (!HashUtils.sha256(request.getOtp()).equalsIgnoreCase(challenge.getOtpHash())) {
      restoreFailedChallenge(challengeKey, challenge, remainingTtl);
    }

    String verificationToken = UUID.randomUUID().toString();
    StepUpVerificationToken token =
        StepUpVerificationToken.builder()
            .accountId(accountId)
            .action(challenge.getAction())
            .build();
    saveValue(TOKEN_PREFIX + verificationToken, token, TOKEN_EXPIRY_SECONDS);

    return StepUpConfirmationResponse.builder()
        .verificationToken(verificationToken)
        .action(challenge.getAction())
        .expiresInSeconds(TOKEN_EXPIRY_SECONDS)
        .build();
  }

  @Override
  public void consumeToken(UUID accountId, StepUpAction action, String verificationToken) {
    if (!StringUtils.hasText(verificationToken)) {
      throw stepUpRequired();
    }
    Object rawToken = redisService.getAndDelete(TOKEN_PREFIX + verificationToken.trim());
    if (rawToken == null) {
      throw stepUpRequired();
    }
    StepUpVerificationToken token = deserialize(rawToken, StepUpVerificationToken.class);
    if (!accountId.equals(token.getAccountId()) || action != token.getAction()) {
      throw stepUpRequired();
    }
  }

  private Account requireAccount(UUID accountId) {
    return accountRepository
        .findById(accountId)
        .orElseThrow(() -> new ResourceNotFoundException("Account not found"));
  }

  private void restoreFailedChallenge(
      String challengeKey, StepUpChallenge challenge, Long remainingTtl) {
    int attempts = challenge.getAttempts() + 1;
    if (attempts >= MAX_OTP_ATTEMPTS) {
      throw new BusinessException(ErrorCode.AUTH_OTP_MAX_ATTEMPTS);
    }
    challenge.setAttempts(attempts);
    long ttl = remainingTtl != null && remainingTtl > 0 ? remainingTtl : CHALLENGE_EXPIRY_SECONDS;
    saveValue(challengeKey, challenge, ttl);
    throw invalidOtp();
  }

  private String generateOtpCode() {
    if (StringUtils.hasText(fixedOtpCode)) {
      return fixedOtpCode;
    }
    return String.format("%06d", secureRandom.nextInt(1_000_000));
  }

  private void saveValue(String key, Object value, long ttlSeconds) {
    try {
      redisService.setWithTTL(
          key, objectMapper.writeValueAsString(value), ttlSeconds, TimeUnit.SECONDS);
    } catch (JsonProcessingException exception) {
      log.error("Failed to serialize step-up verification state");
      throw new BusinessException(ErrorCode.INTERNAL_ERROR);
    }
  }

  private <T> T deserialize(Object rawValue, Class<T> valueType) {
    try {
      if (rawValue instanceof String json) {
        return objectMapper.readValue(json, valueType);
      }
      return objectMapper.convertValue(rawValue, valueType);
    } catch (Exception exception) {
      log.error("Failed to deserialize step-up verification state");
      throw new BusinessException(ErrorCode.INTERNAL_ERROR);
    }
  }

  private BusinessException invalidOtp() {
    return new BusinessException(ErrorCode.AUTH_OTP_INVALID_OR_EXPIRED);
  }

  private BusinessException stepUpRequired() {
    return new BusinessException(ErrorCode.ACCOUNT_STEPUP_REQUIRED);
  }
}
