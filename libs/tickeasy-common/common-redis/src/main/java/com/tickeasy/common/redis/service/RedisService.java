package com.tickeasy.common.redis.service;

import java.time.Duration;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBean;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
@ConditionalOnBean(RedisTemplate.class)
public class RedisService {

  private final RedisTemplate<String, Object> redisTemplate;

  /** Set a value in Redis with no expiration. */
  public void set(String key, Object value) {
    redisTemplate.opsForValue().set(key, value);
  }

  /** Set a value in Redis with an expiration time. */
  public void setWithTTL(String key, Object value, long timeout, TimeUnit unit) {
    redisTemplate.opsForValue().set(key, value, timeout, unit);
  }

  /** Set a value with a positive duration. */
  public void set(String key, Object value, Duration ttl) {
    redisTemplate.opsForValue().set(key, value, ttl);
  }

  /** Get a value from Redis. */
  public Object get(String key) {
    return redisTemplate.opsForValue().get(key);
  }

  /** Reads and type-checks a cached value. */
  public <T> T get(String key, Class<T> type) {
    Object value = get(key);
    return value == null ? null : type.cast(value);
  }

  /** Delete a value from Redis. */
  public void delete(String key) {
    redisTemplate.delete(key);
  }

  /** Check if a key exists in Redis. */
  public boolean exists(String key) {
    return Boolean.TRUE.equals(redisTemplate.hasKey(key));
  }

  /** Increment a numeric value in Redis by 1. */
  public Long increment(String key) {
    return redisTemplate.opsForValue().increment(key);
  }

  /** Increment a numeric value in Redis by delta. */
  public Long increment(String key, long delta) {
    return redisTemplate.opsForValue().increment(key, delta);
  }

  /** Set an expiration on a key. */
  public Boolean expire(String key, long timeout, TimeUnit unit) {
    return redisTemplate.expire(key, timeout, unit);
  }

  /** Get a value and delete the key atomically. */
  public Object getAndDelete(String key) {
    return redisTemplate.opsForValue().getAndDelete(key);
  }

  /** Add one or more members to a set. */
  public Long sAdd(String key, Object... values) {
    return redisTemplate.opsForSet().add(key, values);
  }

  /** Remove one or more members from a set. */
  public Long sRem(String key, Object... values) {
    return redisTemplate.opsForSet().remove(key, values);
  }

  /** Get all members of a set. */
  public Set<Object> sMembers(String key) {
    return redisTemplate.opsForSet().members(key);
  }

  /** Get the time to live for a key in seconds. */
  public Long getExpire(String key) {
    return redisTemplate.getExpire(key);
  }

  /** Get the time to live for a key in the given time unit. */
  public Long getExpire(String key, TimeUnit unit) {
    return redisTemplate.getExpire(key, unit);
  }
}
