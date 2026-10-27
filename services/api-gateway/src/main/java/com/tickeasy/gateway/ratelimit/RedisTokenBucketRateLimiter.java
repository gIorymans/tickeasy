package com.tickeasy.gateway.ratelimit;

import com.tickeasy.gateway.config.RateLimitProperties;
import java.util.ArrayList;
import java.util.List;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.stereotype.Component;
import reactor.core.publisher.Mono;

/**
 * Token bucket stored in Redis and updated by one Lua script, so every gateway instance shares the
 * same budget per key. The script reads the clock from Redis to avoid drift between instances.
 */
@Slf4j
@Component
public class RedisTokenBucketRateLimiter {

  @SuppressWarnings({"unchecked", "rawtypes"})
  private static final RedisScript<List<Long>> TOKEN_BUCKET_SCRIPT =
      (RedisScript)
          RedisScript.of(
              """
              local capacity = tonumber(ARGV[1])
              local period_ms = tonumber(ARGV[2])
              local requested = tonumber(ARGV[3])
              local time = redis.call('TIME')
              local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
              local state = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
              local tokens = tonumber(state[1])
              local ts = tonumber(state[2])
              if tokens == nil or ts == nil then
                tokens = capacity
                ts = now
              end
              local elapsed = math.max(0, now - ts)
              tokens = math.min(capacity, tokens + elapsed * capacity / period_ms)
              local allowed = 0
              local retry_ms = 0
              if tokens >= requested then
                tokens = tokens - requested
                allowed = 1
              else
                retry_ms = math.ceil((requested - tokens) * period_ms / capacity)
              end
              redis.call('HSET', KEYS[1], 'tokens', tostring(tokens), 'ts', tostring(now))
              redis.call('PEXPIRE', KEYS[1], period_ms)
              return {allowed, math.floor(tokens), retry_ms}
              """,
              List.class);

  private final ReactiveStringRedisTemplate redisTemplate;

  public RedisTokenBucketRateLimiter(ReactiveStringRedisTemplate redisTemplate) {
    this.redisTemplate = redisTemplate;
  }

  /**
   * Takes one token from the bucket identified by {@code key}.
   *
   * <p>Fails open: if Redis is unreachable the request is allowed, because rejecting all traffic
   * would turn a cache outage into a full platform outage.
   *
   * @param key Redis key of the bucket
   * @param policy bucket size and refill period
   * @return decision with the remaining tokens and, when rejected, the wait before a retry
   */
  public Mono<Decision> tryConsume(String key, RateLimitProperties.Policy policy) {
    List<String> args =
        List.of(
            String.valueOf(policy.getLimit()), String.valueOf(policy.getPeriod().toMillis()), "1");
    return redisTemplate
        .execute(TOKEN_BUCKET_SCRIPT, List.of(key), args)
        .reduce(
            new ArrayList<Long>(),
            (values, chunk) -> {
              values.addAll(chunk);
              return values;
            })
        .map(values -> new Decision(values.get(0) == 1L, values.get(1), values.get(2)))
        .onErrorResume(
            e -> {
              log.warn("Rate limiter unavailable, allowing request for key {}", key, e);
              return Mono.just(new Decision(true, -1, 0));
            });
  }

  /**
   * Outcome of a token request.
   *
   * @param allowed whether the request may proceed
   * @param remaining tokens left, or -1 when unknown because Redis was unavailable
   * @param retryAfterMillis wait before a retry can succeed, 0 when allowed
   */
  public record Decision(boolean allowed, long remaining, long retryAfterMillis) {}
}
