package com.tickeasy.identity.ratelimit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.redis.service.RedisService;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.reflect.MethodSignature;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

class RateLimitAspectTest {

  private FakeRedisService redisService;
  private MockEnvironment environment;
  private RateLimitAspect aspect;

  static class FakeRedisService extends RedisService {
    final Map<String, Object> storage = new HashMap<>();
    final Map<String, Long> expires = new HashMap<>();

    FakeRedisService() {
      super(null);
    }

    @Override
    public boolean exists(String key) {
      return storage.containsKey(key);
    }

    @Override
    public void delete(String key) {
      storage.remove(key);
      expires.remove(key);
    }

    @Override
    public Long increment(String key) {
      long curr = storage.containsKey(key) ? ((Number) storage.get(key)).longValue() : 0L;
      long next = curr + 1;
      storage.put(key, next);
      return next;
    }

    @Override
    public Boolean expire(String key, long timeout, TimeUnit unit) {
      expires.put(key, unit.toSeconds(timeout));
      return true;
    }

    @Override
    public void setWithTTL(String key, Object value, long timeout, TimeUnit unit) {
      storage.put(key, value);
      expires.put(key, unit.toSeconds(timeout));
    }
  }

  record LoginRequest(String email, String password) {}

  static class SampleAuthService {
    @RateLimited(
        name = "auth",
        key = "#request.email().trim().toLowerCase()",
        maxFailures = "5",
        lockDuration = "15m",
        countOn = {"AUTH_INVALID_CREDENTIALS"})
    public String login(LoginRequest request) {
      return "SUCCESS";
    }
  }

  @BeforeEach
  void setUp() {
    redisService = new FakeRedisService();
    environment = new MockEnvironment();
    aspect = new RateLimitAspect(redisService, environment);
  }

  private ProceedingJoinPoint createJoinPoint(
      LoginRequest request, Throwable toThrow, AtomicBoolean methodCalled) throws Exception {
    Method method = SampleAuthService.class.getMethod("login", LoginRequest.class);
    MethodSignature signature =
        (MethodSignature)
            Proxy.newProxyInstance(
                MethodSignature.class.getClassLoader(),
                new Class<?>[] {MethodSignature.class},
                (proxy, m, args) -> {
                  String name = m.getName();
                  if ("getMethod".equals(name)) {
                    return method;
                  } else if ("getParameterNames".equals(name)) {
                    return new String[] {"request"};
                  } else if ("getParameterTypes".equals(name)) {
                    return method.getParameterTypes();
                  } else if ("getReturnType".equals(name)) {
                    return String.class;
                  }
                  return null;
                });

    return (ProceedingJoinPoint)
        Proxy.newProxyInstance(
            ProceedingJoinPoint.class.getClassLoader(),
            new Class<?>[] {ProceedingJoinPoint.class},
            (proxy, m, args) -> {
              String name = m.getName();
              if ("proceed".equals(name)) {
                methodCalled.set(true);
                if (toThrow != null) {
                  throw toThrow;
                }
                return "SUCCESS";
              } else if ("getArgs".equals(name)) {
                return new Object[] {request};
              } else if ("getSignature".equals(name)) {
                return signature;
              }
              return null;
            });
  }

  private RateLimited getRateLimitedAnnotation() throws Exception {
    return SampleAuthService.class
        .getMethod("login", LoginRequest.class)
        .getAnnotation(RateLimited.class);
  }

  @Test
  void login_wrongPassword_incrementsCounter() throws Throwable {
    LoginRequest request = new LoginRequest("user@example.com", "wrongpass");
    RateLimited rateLimited = getRateLimitedAnnotation();

    for (int i = 1; i <= 4; i++) {
      AtomicBoolean methodCalled = new AtomicBoolean(false);
      ProceedingJoinPoint jp =
          createJoinPoint(
              request, new BusinessException(ErrorCode.AUTH_INVALID_CREDENTIALS), methodCalled);

      assertThatThrownBy(() -> aspect.enforceRateLimit(jp, rateLimited))
          .isInstanceOf(BusinessException.class)
          .matches(
              ex -> ((BusinessException) ex).getErrorCode() == ErrorCode.AUTH_INVALID_CREDENTIALS);

      assertThat(methodCalled).isTrue();
      assertThat(redisService.storage.get("identity:auth:fail:user@example.com"))
          .isEqualTo((long) i);
    }

    assertThat(redisService.storage.containsKey("identity:auth:lock:user@example.com")).isFalse();
    assertThat(redisService.expires.get("identity:auth:fail:user@example.com")).isEqualTo(900L);
  }

  @Test
  void login_exceedsMaxFailures_setsLockAndThrowsRateLimited() throws Throwable {
    LoginRequest request = new LoginRequest("user@example.com", "wrongpass");
    RateLimited rateLimited = getRateLimitedAnnotation();

    // 4 previous failures
    redisService.storage.put("identity:auth:fail:user@example.com", 4L);

    AtomicBoolean methodCalled = new AtomicBoolean(false);
    ProceedingJoinPoint jp =
        createJoinPoint(
            request, new BusinessException(ErrorCode.AUTH_INVALID_CREDENTIALS), methodCalled);

    assertThatThrownBy(() -> aspect.enforceRateLimit(jp, rateLimited))
        .isInstanceOf(BusinessException.class)
        .matches(
            ex -> ((BusinessException) ex).getErrorCode() == ErrorCode.AUTH_LOGIN_RATE_LIMITED);

    assertThat(methodCalled).isTrue();
    assertThat(redisService.storage.get("identity:auth:fail:user@example.com")).isEqualTo(5L);
    assertThat(redisService.storage.containsKey("identity:auth:lock:user@example.com")).isTrue();
    assertThat(redisService.expires.get("identity:auth:lock:user@example.com")).isEqualTo(900L);
  }

  @Test
  void login_whileLocked_rejectsEvenWithCorrectPassword() throws Throwable {
    LoginRequest request = new LoginRequest("user@example.com", "correctpass");
    RateLimited rateLimited = getRateLimitedAnnotation();

    redisService.storage.put("identity:auth:lock:user@example.com", "1234567890");

    AtomicBoolean methodCalled = new AtomicBoolean(false);
    ProceedingJoinPoint jp = createJoinPoint(request, null, methodCalled);

    assertThatThrownBy(() -> aspect.enforceRateLimit(jp, rateLimited))
        .isInstanceOf(BusinessException.class)
        .matches(
            ex -> ((BusinessException) ex).getErrorCode() == ErrorCode.AUTH_LOGIN_RATE_LIMITED);

    // Method MUST NOT be called
    assertThat(methodCalled).isFalse();
  }

  @Test
  void login_afterLockExpires_allowsLoginAgain() throws Throwable {
    LoginRequest request = new LoginRequest("user@example.com", "correctpass");
    RateLimited rateLimited = getRateLimitedAnnotation();

    // Lock has expired (no longer in redis)
    redisService.delete("identity:auth:lock:user@example.com");

    AtomicBoolean methodCalled = new AtomicBoolean(false);
    ProceedingJoinPoint jp = createJoinPoint(request, null, methodCalled);

    Object result = aspect.enforceRateLimit(jp, rateLimited);

    assertThat(result).isEqualTo("SUCCESS");
    assertThat(methodCalled).isTrue();
  }

  @Test
  void login_success_resetsFailedCounter() throws Throwable {
    LoginRequest request = new LoginRequest("user@example.com", "correctpass");
    RateLimited rateLimited = getRateLimitedAnnotation();

    redisService.storage.put("identity:auth:fail:user@example.com", 3L);

    AtomicBoolean methodCalled = new AtomicBoolean(false);
    ProceedingJoinPoint jp = createJoinPoint(request, null, methodCalled);

    Object result = aspect.enforceRateLimit(jp, rateLimited);

    assertThat(result).isEqualTo("SUCCESS");
    assertThat(methodCalled).isTrue();
    assertThat(redisService.storage.containsKey("identity:auth:fail:user@example.com")).isFalse();
    assertThat(redisService.storage.containsKey("identity:auth:lock:user@example.com")).isFalse();
  }

  @Test
  void login_otherException_doesNotIncrementCounter() throws Throwable {
    LoginRequest request = new LoginRequest("user@example.com", "pass");
    RateLimited rateLimited = getRateLimitedAnnotation();

    AtomicBoolean methodCalled = new AtomicBoolean(false);
    ProceedingJoinPoint jp =
        createJoinPoint(
            request, new BusinessException(ErrorCode.AUTH_ACCOUNT_LOCKED), methodCalled);

    assertThatThrownBy(() -> aspect.enforceRateLimit(jp, rateLimited))
        .isInstanceOf(BusinessException.class)
        .matches(ex -> ((BusinessException) ex).getErrorCode() == ErrorCode.AUTH_ACCOUNT_LOCKED);

    assertThat(methodCalled).isTrue();
    assertThat(redisService.storage.containsKey("identity:auth:fail:user@example.com")).isFalse();
  }
}
