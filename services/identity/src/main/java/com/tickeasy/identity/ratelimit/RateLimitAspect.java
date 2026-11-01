package com.tickeasy.identity.ratelimit;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.redis.service.RedisService;
import java.lang.reflect.Method;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.Locale;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.reflect.MethodSignature;
import org.springframework.core.DefaultParameterNameDiscoverer;
import org.springframework.core.ParameterNameDiscoverer;
import org.springframework.core.env.Environment;
import org.springframework.expression.ExpressionParser;
import org.springframework.expression.spel.standard.SpelExpressionParser;
import org.springframework.expression.spel.support.StandardEvaluationContext;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

/** Aspect enforcing rate limiting for methods annotated with {@link RateLimited}. */
@Slf4j
@Aspect
@Component
@RequiredArgsConstructor
public class RateLimitAspect {

  private static final String DEFAULT_LOCK_DURATION = "15m";
  private static final int DEFAULT_MAX_FAILURES = 5;

  private final RedisService redisService;
  private final Environment environment;

  private final ExpressionParser expressionParser = new SpelExpressionParser();
  private final ParameterNameDiscoverer parameterNameDiscoverer =
      new DefaultParameterNameDiscoverer();

  @Around("@annotation(rateLimited)")
  public Object enforceRateLimit(ProceedingJoinPoint joinPoint, RateLimited rateLimited)
      throws Throwable {
    String key = evaluateKey(joinPoint, rateLimited.key());
    String name = rateLimited.name();

    String failKey = "identity:" + name + ":fail:" + key;
    String lockKey = "identity:" + name + ":lock:" + key;

    int maxFailures = resolveMaxFailures(rateLimited.maxFailures());
    Duration lockDuration = resolveLockDuration(rateLimited.lockDuration());
    long lockSeconds = lockDuration.toSeconds();

    // 1. Check if currently locked
    if (redisService.exists(lockKey)) {
      log.warn("Rate limit active for key {}. Operation rejected.", lockKey);
      throw new BusinessException(ErrorCode.AUTH_LOGIN_RATE_LIMITED);
    }

    // 2. Proceed with method execution
    Object result;
    try {
      result = joinPoint.proceed();
    } catch (BusinessException ex) {
      if (ex.getErrorCode() != null && isCountedError(ex.getErrorCode(), rateLimited.countOn())) {
        handleFailure(failKey, lockKey, maxFailures, lockSeconds);
      }
      throw ex;
    }

    // 3. On success, reset fail and lock keys
    redisService.delete(failKey);
    redisService.delete(lockKey);
    return result;
  }

  private void handleFailure(String failKey, String lockKey, int maxFailures, long lockSeconds) {
    Long count = redisService.increment(failKey);
    if (count != null && count == 1L) {
      redisService.expire(failKey, lockSeconds, TimeUnit.SECONDS);
    }

    if (count != null && count >= maxFailures) {
      long unlockEpoch = Instant.now().getEpochSecond() + lockSeconds;
      redisService.setWithTTL(lockKey, String.valueOf(unlockEpoch), lockSeconds, TimeUnit.SECONDS);
      log.warn(
          "Max failures ({}) exceeded for key {}. Locked for {} seconds until epoch {}.",
          maxFailures,
          lockKey,
          lockSeconds,
          unlockEpoch);
      throw new BusinessException(ErrorCode.AUTH_LOGIN_RATE_LIMITED);
    }
  }

  private boolean isCountedError(ErrorCode errorCode, String[] countOn) {
    if (countOn == null || countOn.length == 0) {
      return false;
    }
    String codeName = errorCode.name();
    return Arrays.asList(countOn).contains(codeName);
  }

  private String evaluateKey(ProceedingJoinPoint joinPoint, String expressionString) {
    MethodSignature signature = (MethodSignature) joinPoint.getSignature();
    Method method = signature.getMethod();
    Object[] args = joinPoint.getArgs();
    String[] paramNames = parameterNameDiscoverer.getParameterNames(method);

    StandardEvaluationContext context = new StandardEvaluationContext();
    if (paramNames != null) {
      for (int i = 0; i < paramNames.length; i++) {
        context.setVariable(paramNames[i], args[i]);
      }
    }

    Object evaluated = expressionParser.parseExpression(expressionString).getValue(context);
    if (evaluated == null) {
      return "";
    }
    return evaluated.toString().trim().toLowerCase(Locale.ROOT);
  }

  private int resolveMaxFailures(String maxFailuresConfig) {
    if (StringUtils.hasText(maxFailuresConfig)) {
      String resolved =
          environment != null
              ? environment.resolvePlaceholders(maxFailuresConfig)
              : maxFailuresConfig;
      return Integer.parseInt(resolved.trim());
    }
    if (environment != null && environment.containsProperty("tickeasy.auth.login-max-failures")) {
      return environment.getProperty(
          "tickeasy.auth.login-max-failures", Integer.class, DEFAULT_MAX_FAILURES);
    }
    return DEFAULT_MAX_FAILURES;
  }

  private Duration resolveLockDuration(String lockDurationConfig) {
    String durationStr = lockDurationConfig;
    if (StringUtils.hasText(durationStr)) {
      if (environment != null) {
        durationStr = environment.resolvePlaceholders(durationStr);
      }
    } else if (environment != null
        && environment.containsProperty("tickeasy.auth.login-lock-duration")) {
      durationStr =
          environment.getProperty("tickeasy.auth.login-lock-duration", DEFAULT_LOCK_DURATION);
    } else {
      durationStr = DEFAULT_LOCK_DURATION;
    }
    return parseDuration(durationStr);
  }

  static Duration parseDuration(String value) {
    if (!StringUtils.hasText(value)) {
      return Duration.ofMinutes(15);
    }
    String trimmed = value.trim().toLowerCase(Locale.ROOT);
    try {
      if (trimmed.endsWith("ms")) {
        return Duration.ofMillis(Long.parseLong(trimmed.substring(0, trimmed.length() - 2)));
      } else if (trimmed.endsWith("m")) {
        return Duration.ofMinutes(Long.parseLong(trimmed.substring(0, trimmed.length() - 1)));
      } else if (trimmed.endsWith("s")) {
        return Duration.ofSeconds(Long.parseLong(trimmed.substring(0, trimmed.length() - 1)));
      } else if (trimmed.endsWith("h")) {
        return Duration.ofHours(Long.parseLong(trimmed.substring(0, trimmed.length() - 1)));
      } else if (trimmed.endsWith("d")) {
        return Duration.ofDays(Long.parseLong(trimmed.substring(0, trimmed.length() - 1)));
      }
      return Duration.parse(value);
    } catch (Exception e) {
      return Duration.ofSeconds(Long.parseLong(trimmed));
    }
  }
}
