package com.tickeasy.identity.service.impl;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ResourceNotFoundException;
import com.tickeasy.common.redis.service.RedisService;
import com.tickeasy.identity.model.dto.PendingRegistration;
import com.tickeasy.identity.model.dto.request.ConfirmEmailVerificationRequest;
import com.tickeasy.identity.model.dto.request.RegistrationRequest;
import com.tickeasy.identity.model.dto.request.SendEmailVerificationRequest;
import com.tickeasy.identity.model.dto.response.AuthSessionResponse;
import com.tickeasy.identity.model.dto.response.RegistrationResponse;
import com.tickeasy.identity.model.dto.response.SendEmailVerificationResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.model.enums.OtpPurpose;
import com.tickeasy.identity.model.mapper.AccountMapper;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.security.HashUtils;
import com.tickeasy.identity.service.AuthSessionTokenService;
import com.tickeasy.identity.service.OtpSender;
import com.tickeasy.identity.service.RegistrationService;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Locale;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

@Slf4j
@Service
@RequiredArgsConstructor
public class RegistrationServiceImpl implements RegistrationService {

  private static final String REG_PENDING_PREFIX = "identity:reg:pending:";
  private static final int OTP_EXPIRY_SECONDS = 600;
  private static final int MAX_OTP_ATTEMPTS = 5;

  private final AccountRepository accountRepository;
  private final PasswordEncoder passwordEncoder;
  private final RedisService redisService;
  private final OtpSender otpSender;
  private final AuthSessionTokenService authSessionTokenService;
  private final AccountMapper accountMapper;
  private final ObjectMapper objectMapper;

  private final SecureRandom secureRandom = new SecureRandom();

  @Value("${tickeasy.auth.otp.fixed-code:}")
  private String fixedOtpCode;

  @Override
  @Transactional
  public RegistrationResponse register(RegistrationRequest request) {
    if (!Boolean.TRUE.equals(request.getTermsAccepted())) {
      throw new BusinessException(ErrorCode.AUTH_TERMS_NOT_ACCEPTED);
    }

    String normalizedEmail = request.getEmail().trim().toLowerCase(Locale.ROOT);

    boolean emailInUse =
        accountRepository
            .findByEmail(normalizedEmail)
            .filter(account -> account.getStatus() != AccountStatus.DELETED)
            .isPresent();
    if (emailInUse) {
      throw new BusinessException(ErrorCode.AUTH_EMAIL_ALREADY_EXISTS);
    }

    String passwordHash = passwordEncoder.encode(request.getPassword());
    String otp = generateOtpCode();
    String otpHash = HashUtils.sha256(otp);

    PendingRegistration pending =
        PendingRegistration.builder()
            .email(normalizedEmail)
            .passwordHash(passwordHash)
            .fullName(request.getFullName())
            .displayName(request.getDisplayName())
            .termsVersion(request.getTermsVersion())
            .otpHash(otpHash)
            .attempts(0)
            .build();

    savePendingRegistration(normalizedEmail, pending, OTP_EXPIRY_SECONDS);

    otpSender.sendOtp(normalizedEmail, OtpPurpose.REGISTRATION, otp, OTP_EXPIRY_SECONDS);

    return RegistrationResponse.builder()
        .email(normalizedEmail)
        .verificationRequired(true)
        .expiresInSeconds(OTP_EXPIRY_SECONDS)
        .build();
  }

  @Override
  @Transactional
  public SendEmailVerificationResponse resendVerification(SendEmailVerificationRequest request) {
    String normalizedEmail = request.getEmail().trim().toLowerCase(Locale.ROOT);

    PendingRegistration pending = getPendingRegistration(normalizedEmail);
    if (pending == null) {
      throw new ResourceNotFoundException("Pending registration not found or has expired");
    }

    String otp = generateOtpCode();
    String otpHash = HashUtils.sha256(otp);

    pending.setOtpHash(otpHash);
    pending.setAttempts(0);

    savePendingRegistration(normalizedEmail, pending, OTP_EXPIRY_SECONDS);

    otpSender.sendOtp(normalizedEmail, OtpPurpose.REGISTRATION, otp, OTP_EXPIRY_SECONDS);

    return SendEmailVerificationResponse.builder()
        .email(normalizedEmail)
        .expiresInSeconds(OTP_EXPIRY_SECONDS)
        .build();
  }

  @Override
  @Transactional
  public AuthSessionResponse confirmVerification(ConfirmEmailVerificationRequest request) {
    String normalizedEmail = request.getEmail().trim().toLowerCase(Locale.ROOT);

    PendingRegistration pending = getPendingRegistration(normalizedEmail);
    if (pending == null) {
      throw new BusinessException(ErrorCode.AUTH_OTP_INVALID_OR_EXPIRED);
    }

    if (pending.getAttempts() >= MAX_OTP_ATTEMPTS) {
      redisService.delete(REG_PENDING_PREFIX + normalizedEmail);
      throw new BusinessException(ErrorCode.AUTH_OTP_MAX_ATTEMPTS);
    }

    String inputOtpHash = HashUtils.sha256(request.getOtp());
    if (!inputOtpHash.equalsIgnoreCase(pending.getOtpHash())) {
      int newAttempts = pending.getAttempts() + 1;
      pending.setAttempts(newAttempts);

      if (newAttempts >= MAX_OTP_ATTEMPTS) {
        redisService.delete(REG_PENDING_PREFIX + normalizedEmail);
        throw new BusinessException(ErrorCode.AUTH_OTP_MAX_ATTEMPTS);
      }

      Long remainingTtl = redisService.getExpire(REG_PENDING_PREFIX + normalizedEmail);
      long ttl = (remainingTtl != null && remainingTtl > 0) ? remainingTtl : OTP_EXPIRY_SECONDS;
      savePendingRegistration(normalizedEmail, pending, ttl);

      throw new BusinessException(ErrorCode.AUTH_OTP_INVALID_OR_EXPIRED);
    }

    boolean emailInUse =
        accountRepository
            .findByEmail(normalizedEmail)
            .filter(account -> account.getStatus() != AccountStatus.DELETED)
            .isPresent();
    if (emailInUse) {
      redisService.delete(REG_PENDING_PREFIX + normalizedEmail);
      throw new BusinessException(ErrorCode.AUTH_EMAIL_ALREADY_EXISTS);
    }

    Account account = accountMapper.toAccount(pending);
    account.setStatus(AccountStatus.ACTIVE);
    account.setTermsAcceptedAt(Instant.now());

    try {
      account = accountRepository.saveAndFlush(account);
    } catch (DataIntegrityViolationException e) {
      log.warn("Account unique constraint violation during registration: {}", normalizedEmail);
      redisService.delete(REG_PENDING_PREFIX + normalizedEmail);
      throw new BusinessException(ErrorCode.AUTH_EMAIL_ALREADY_EXISTS);
    }

    redisService.delete(REG_PENDING_PREFIX + normalizedEmail);

    return authSessionTokenService.createSession(account);
  }

  @Override
  public boolean matchesPendingRegistration(String email, String rawPassword) {
    PendingRegistration pending = getPendingRegistration(email);
    return pending != null && passwordEncoder.matches(rawPassword, pending.getPasswordHash());
  }

  private String generateOtpCode() {
    if (StringUtils.hasText(fixedOtpCode)) {
      return fixedOtpCode;
    }
    return String.format("%06d", secureRandom.nextInt(1_000_000));
  }

  private void savePendingRegistration(String email, PendingRegistration pending, long ttlSeconds) {
    try {
      String json = objectMapper.writeValueAsString(pending);
      redisService.setWithTTL(REG_PENDING_PREFIX + email, json, ttlSeconds, TimeUnit.SECONDS);
    } catch (JsonProcessingException e) {
      log.error("Failed to serialize pending registration for email: {}", email, e);
      throw new BusinessException(ErrorCode.INTERNAL_ERROR);
    }
  }

  private PendingRegistration getPendingRegistration(String email) {
    Object raw = redisService.get(REG_PENDING_PREFIX + email);
    if (raw == null) {
      return null;
    }
    try {
      if (raw instanceof String jsonString) {
        return objectMapper.readValue(jsonString, PendingRegistration.class);
      }
      return objectMapper.convertValue(raw, PendingRegistration.class);
    } catch (Exception e) {
      log.error("Failed to deserialize pending registration for email: {}", email, e);
      throw new BusinessException(ErrorCode.INTERNAL_ERROR);
    }
  }
}
