package com.tickeasy.common.idempotency;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import java.time.Duration;
import java.util.List;
import java.util.Optional;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.data.redis.core.script.RedisScript;

/**
 * Redis implementation. Complete and release compare the stored value with the caller's claim in a
 * Lua script, so a request whose claim expired cannot overwrite or delete another request's claim.
 */
public class RedisIdempotencyStore implements IdempotencyStore {

  // A key can expire between the failed SETNX and the GET; retry the claim a few times.
  private static final int MAX_ACQUIRE_ATTEMPTS = 3;

  private static final RedisScript<Long> COMPLETE_SCRIPT =
      new DefaultRedisScript<>(
          "if redis.call('GET', KEYS[1]) == ARGV[1] then "
              + "redis.call('SET', KEYS[1], ARGV[2], 'PX', ARGV[3]) return 1 end return 0",
          Long.class);

  private static final RedisScript<Long> RELEASE_SCRIPT =
      new DefaultRedisScript<>(
          "if redis.call('GET', KEYS[1]) == ARGV[1] then "
              + "return redis.call('DEL', KEYS[1]) end return 0",
          Long.class);

  private final StringRedisTemplate redisTemplate;
  private final ObjectMapper objectMapper = JsonMapper.builder().build();

  public RedisIdempotencyStore(StringRedisTemplate redisTemplate) {
    this.redisTemplate = redisTemplate;
  }

  @Override
  public Optional<IdempotencyRecord> tryAcquire(
      String key, IdempotencyRecord inProgress, Duration lockTimeout) {
    String value = serialize(inProgress);
    for (int attempt = 0; attempt < MAX_ACQUIRE_ATTEMPTS; attempt++) {
      if (Boolean.TRUE.equals(redisTemplate.opsForValue().setIfAbsent(key, value, lockTimeout))) {
        return Optional.empty();
      }
      String existing = redisTemplate.opsForValue().get(key);
      if (existing != null) {
        return Optional.of(deserialize(existing));
      }
    }
    throw new IllegalStateException("Could not claim idempotency key " + key);
  }

  @Override
  public boolean complete(
      String key, IdempotencyRecord inProgress, IdempotencyRecord completed, Duration ttl) {
    Long updated =
        redisTemplate.execute(
            COMPLETE_SCRIPT,
            List.of(key),
            serialize(inProgress),
            serialize(completed),
            String.valueOf(ttl.toMillis()));
    return updated != null && updated == 1L;
  }

  @Override
  public void release(String key, IdempotencyRecord inProgress) {
    redisTemplate.execute(RELEASE_SCRIPT, List.of(key), serialize(inProgress));
  }

  private String serialize(IdempotencyRecord record) {
    try {
      return objectMapper.writeValueAsString(record);
    } catch (JsonProcessingException e) {
      throw new IllegalStateException("Failed to serialize idempotency record", e);
    }
  }

  private IdempotencyRecord deserialize(String value) {
    try {
      return objectMapper.readValue(value, IdempotencyRecord.class);
    } catch (JsonProcessingException e) {
      throw new IllegalStateException("Failed to read idempotency record", e);
    }
  }
}
