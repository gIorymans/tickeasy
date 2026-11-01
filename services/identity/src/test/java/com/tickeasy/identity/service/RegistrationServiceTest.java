package com.tickeasy.identity.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ResourceNotFoundException;
import com.tickeasy.common.redis.service.RedisService;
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
import com.tickeasy.identity.model.mapper.AccountMapperImpl;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.service.impl.RegistrationServiceImpl;
import java.lang.reflect.Field;
import java.lang.reflect.Proxy;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;

class RegistrationServiceTest {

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
    public Object get(String key) {
      return storage.get(key);
    }

    @Override
    public void delete(String key) {
      storage.remove(key);
      expires.remove(key);
    }

    @Override
    public boolean exists(String key) {
      return storage.containsKey(key);
    }

    @Override
    public Long getExpire(String key) {
      return expires.getOrDefault(key, -1L);
    }
  }

  private static class FakeOtpSender implements OtpSender {
    String sentEmail;
    OtpPurpose sentPurpose;
    String sentOtp;
    int sentExpiresInSeconds;

    @Override
    public void sendOtp(String email, OtpPurpose purpose, String otp, int expiresInSeconds) {
      this.sentEmail = email;
      this.sentPurpose = purpose;
      this.sentOtp = otp;
      this.sentExpiresInSeconds = expiresInSeconds;
    }
  }

  private static class FakePasswordEncoder implements PasswordEncoder {
    @Override
    public String encode(CharSequence rawPassword) {
      return "encoded_" + rawPassword;
    }

    @Override
    public boolean matches(CharSequence rawPassword, String encodedPassword) {
      return ("encoded_" + rawPassword).equals(encodedPassword);
    }
  }

  private static class FakeAuthSessionTokenService implements AuthSessionTokenService {
    Account lastAccount;

    @Override
    public AuthSessionResponse createSession(Account account) {
      this.lastAccount = account;
      return AuthSessionResponse.builder()
          .accessToken("mock-access-token")
          .refreshToken("mock-refresh-token")
          .tokenType("Bearer")
          .expiresIn(900)
          .account(
              AuthSessionResponse.AccountInfo.builder()
                  .id(account.getId())
                  .email(account.getEmail())
                  .displayName(account.getDisplayName())
                  .roles(List.of("CUSTOMER"))
                  .organizationId(null)
                  .build())
          .build();
    }
  }

  private final Map<String, Account> accountsByEmail = new HashMap<>();
  private RuntimeException throwOnSave;
  private AccountRepository accountRepository;
  private FakeRedisService redisService;
  private FakeOtpSender otpSender;
  private FakePasswordEncoder passwordEncoder;
  private FakeAuthSessionTokenService authSessionTokenService;
  private AccountMapper accountMapper;
  private ObjectMapper objectMapper;
  private RegistrationServiceImpl registrationService;

  @BeforeEach
  void setUp() {
    accountsByEmail.clear();
    throwOnSave = null;

    accountRepository =
        (AccountRepository)
            Proxy.newProxyInstance(
                AccountRepository.class.getClassLoader(),
                new Class<?>[] {AccountRepository.class},
                (proxy, method, args) -> {
                  if ("findByEmail".equals(method.getName())) {
                    String email = (String) args[0];
                    return Optional.ofNullable(accountsByEmail.get(email));
                  }
                  if ("saveAndFlush".equals(method.getName()) || "save".equals(method.getName())) {
                    if (throwOnSave != null) {
                      throw throwOnSave;
                    }
                    Account acc = (Account) args[0];
                    if (acc.getId() == null) {
                      acc.setId(UUID.randomUUID());
                    }
                    accountsByEmail.put(acc.getEmail(), acc);
                    return acc;
                  }
                  return null;
                });

    redisService = new FakeRedisService();
    otpSender = new FakeOtpSender();
    passwordEncoder = new FakePasswordEncoder();
    authSessionTokenService = new FakeAuthSessionTokenService();
    accountMapper = new AccountMapperImpl();
    objectMapper = new ObjectMapper();

    registrationService =
        new RegistrationServiceImpl(
            accountRepository,
            passwordEncoder,
            redisService,
            otpSender,
            authSessionTokenService,
            accountMapper,
            objectMapper);
  }

  @Test
  void register_success() {
    RegistrationRequest request =
        RegistrationRequest.builder()
            .email(" User@Example.COM ")
            .password("Password@123")
            .fullName("Nguyen Van A")
            .displayName("Van A")
            .termsAccepted(true)
            .termsVersion("v1.0")
            .build();

    RegistrationResponse response = registrationService.register(request);

    assertThat(response.getEmail()).isEqualTo("user@example.com");
    assertThat(response.isVerificationRequired()).isTrue();
    assertThat(response.getExpiresInSeconds()).isEqualTo(600);

    // Verify Redis pending registration key
    String redisKey = "identity:reg:pending:user@example.com";
    assertThat(redisService.exists(redisKey)).isTrue();
    assertThat(redisService.getExpire(redisKey)).isEqualTo(600L);

    // Verify OtpSender was invoked
    assertThat(otpSender.sentEmail).isEqualTo("user@example.com");
    assertThat(otpSender.sentPurpose).isEqualTo(OtpPurpose.REGISTRATION);
    assertThat(otpSender.sentOtp).isNotNull();
    assertThat(otpSender.sentExpiresInSeconds).isEqualTo(600);
  }

  @Test
  void register_withFixedOtpCode_usesFixedCode() throws Exception {
    Field fixedCodeField = RegistrationServiceImpl.class.getDeclaredField("fixedOtpCode");
    fixedCodeField.setAccessible(true);
    fixedCodeField.set(registrationService, "654321");

    RegistrationRequest request =
        RegistrationRequest.builder()
            .email("fixed@example.com")
            .password("Password@123")
            .termsAccepted(true)
            .build();

    registrationService.register(request);

    assertThat(otpSender.sentOtp).isEqualTo("654321");
  }

  @Test
  void register_termsNotAccepted_throwsException() {
    RegistrationRequest request =
        RegistrationRequest.builder()
            .email("user@example.com")
            .password("Password@123")
            .termsAccepted(false)
            .build();

    assertThatThrownBy(() -> registrationService.register(request))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.AUTH_TERMS_NOT_ACCEPTED);
  }

  @Test
  void register_emailAlreadyExists_throwsException() {
    Account existing =
        Account.builder().email("existing@example.com").status(AccountStatus.ACTIVE).build();
    accountsByEmail.put("existing@example.com", existing);

    RegistrationRequest request =
        RegistrationRequest.builder()
            .email("existing@example.com")
            .password("Password@123")
            .termsAccepted(true)
            .build();

    assertThatThrownBy(() -> registrationService.register(request))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.AUTH_EMAIL_ALREADY_EXISTS);
  }

  @Test
  void resendVerification_success() {
    String email = "resend@example.com";
    registrationService.register(
        RegistrationRequest.builder()
            .email(email)
            .password("Password@123")
            .termsAccepted(true)
            .build());

    SendEmailVerificationRequest resendReq =
        SendEmailVerificationRequest.builder().email(email).purpose("REGISTRATION").build();
    SendEmailVerificationResponse response = registrationService.resendVerification(resendReq);

    assertThat(response.getEmail()).isEqualTo(email);
    assertThat(response.getExpiresInSeconds()).isEqualTo(600);
    assertThat(otpSender.sentEmail).isEqualTo(email);
  }

  @Test
  void resendVerification_notFound_throwsResourceNotFound() {
    SendEmailVerificationRequest request =
        SendEmailVerificationRequest.builder()
            .email("nonexistent@example.com")
            .purpose("REGISTRATION")
            .build();

    assertThatThrownBy(() -> registrationService.resendVerification(request))
        .isInstanceOf(ResourceNotFoundException.class);
  }

  @Test
  void confirmVerification_success() throws Exception {
    Field fixedCodeField = RegistrationServiceImpl.class.getDeclaredField("fixedOtpCode");
    fixedCodeField.setAccessible(true);
    fixedCodeField.set(registrationService, "123456");

    String email = "confirm@example.com";
    registrationService.register(
        RegistrationRequest.builder()
            .email(email)
            .password("Password@123")
            .fullName("Confirm User")
            .displayName("Confirm")
            .termsAccepted(true)
            .termsVersion("v1.0")
            .build());

    ConfirmEmailVerificationRequest confirmReq =
        ConfirmEmailVerificationRequest.builder().email(email).otp("123456").build();

    AuthSessionResponse sessionResponse = registrationService.confirmVerification(confirmReq);

    assertThat(sessionResponse).isNotNull();
    assertThat(sessionResponse.getAccessToken()).isEqualTo("mock-access-token");
    assertThat(sessionResponse.getAccount().getEmail()).isEqualTo(email);
    assertThat(sessionResponse.getAccount().getRoles()).contains("CUSTOMER");

    // Pending key in Redis must be cleaned up
    assertThat(redisService.exists("identity:reg:pending:" + email)).isFalse();
  }

  @Test
  void confirmVerification_wrongOtp_incrementsAttempts() throws Exception {
    Field fixedCodeField = RegistrationServiceImpl.class.getDeclaredField("fixedOtpCode");
    fixedCodeField.setAccessible(true);
    fixedCodeField.set(registrationService, "123456");

    String email = "wrong@example.com";
    registrationService.register(
        RegistrationRequest.builder()
            .email(email)
            .password("Password@123")
            .termsAccepted(true)
            .build());

    ConfirmEmailVerificationRequest wrongReq =
        ConfirmEmailVerificationRequest.builder().email(email).otp("999999").build();

    assertThatThrownBy(() -> registrationService.confirmVerification(wrongReq))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.AUTH_OTP_INVALID_OR_EXPIRED);

    // Redis key still exists with attempts = 1
    assertThat(redisService.exists("identity:reg:pending:" + email)).isTrue();
  }

  @Test
  void confirmVerification_maxAttemptsReached_deletesKeyAndThrowsMaxAttempts() throws Exception {
    Field fixedCodeField = RegistrationServiceImpl.class.getDeclaredField("fixedOtpCode");
    fixedCodeField.setAccessible(true);
    fixedCodeField.set(registrationService, "123456");

    String email = "maxattempts@example.com";
    registrationService.register(
        RegistrationRequest.builder()
            .email(email)
            .password("Password@123")
            .termsAccepted(true)
            .build());

    ConfirmEmailVerificationRequest wrongReq =
        ConfirmEmailVerificationRequest.builder().email(email).otp("000000").build();

    // Fail 4 times -> AUTH_OTP_INVALID_OR_EXPIRED
    for (int i = 0; i < 4; i++) {
      assertThatThrownBy(() -> registrationService.confirmVerification(wrongReq))
          .isInstanceOf(BusinessException.class)
          .extracting("errorCode")
          .isEqualTo(ErrorCode.AUTH_OTP_INVALID_OR_EXPIRED);
    }

    // 5th time -> AUTH_OTP_MAX_ATTEMPTS
    assertThatThrownBy(() -> registrationService.confirmVerification(wrongReq))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.AUTH_OTP_MAX_ATTEMPTS);

    // Redis key must be deleted
    assertThat(redisService.exists("identity:reg:pending:" + email)).isFalse();
  }

  @Test
  void confirmVerification_raceCondition_uniqueViolationMappedToEmailAlreadyExists()
      throws Exception {
    Field fixedCodeField = RegistrationServiceImpl.class.getDeclaredField("fixedOtpCode");
    fixedCodeField.setAccessible(true);
    fixedCodeField.set(registrationService, "123456");

    String email = "race@example.com";
    throwOnSave = new DataIntegrityViolationException("Unique index violation");

    registrationService.register(
        RegistrationRequest.builder()
            .email(email)
            .password("Password@123")
            .termsAccepted(true)
            .build());

    ConfirmEmailVerificationRequest confirmReq =
        ConfirmEmailVerificationRequest.builder().email(email).otp("123456").build();

    assertThatThrownBy(() -> registrationService.confirmVerification(confirmReq))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.AUTH_EMAIL_ALREADY_EXISTS);
  }
}
