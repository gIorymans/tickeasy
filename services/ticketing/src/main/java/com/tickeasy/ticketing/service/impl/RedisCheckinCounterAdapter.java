package com.tickeasy.ticketing.service.impl;

import com.tickeasy.common.redis.service.RedisService;
import com.tickeasy.ticketing.service.CheckinCounterPort;
import java.util.OptionalLong;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

/** Redis-backed check-in counter keyed by {@code checkin_count:{sessionId}}. */
@Slf4j
@Component
@RequiredArgsConstructor
public class RedisCheckinCounterAdapter implements CheckinCounterPort {

  static final String KEY_PREFIX = "checkin_count:";

  private final ObjectProvider<RedisService> redisServiceProvider;

  @Override
  public void increment(UUID sessionId) {
    RedisService redisService = redisServiceProvider.getIfAvailable();
    if (redisService == null) {
      return;
    }
    String key = keyFor(sessionId);
    try {
      redisService.increment(key);
    } catch (RuntimeException ex) {
      log.warn("Failed to increment Redis check-in counter for session {}", sessionId, ex);
    }
  }

  @Override
  public OptionalLong getCount(UUID sessionId) {
    RedisService redisService = redisServiceProvider.getIfAvailable();
    if (redisService == null) {
      return OptionalLong.empty();
    }
    String key = keyFor(sessionId);
    try {
      Object raw = redisService.get(key);
      if (raw == null) {
        return OptionalLong.empty();
      }
      if (raw instanceof Number number) {
        return OptionalLong.of(number.longValue());
      }
      if (raw instanceof String text && !text.isBlank()) {
        return OptionalLong.of(Long.parseLong(text.trim()));
      }
      log.warn(
          "Unexpected Redis counter value type {} for session {}",
          raw.getClass().getSimpleName(),
          sessionId);
      return OptionalLong.empty();
    } catch (RuntimeException ex) {
      log.warn("Failed to read Redis check-in counter for session {}", sessionId, ex);
      return OptionalLong.empty();
    }
  }

  private static String keyFor(UUID sessionId) {
    return KEY_PREFIX + sessionId;
  }
}
