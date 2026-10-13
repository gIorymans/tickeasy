package com.tickeasy.common.redis.service;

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

  /** Get a value from Redis. */
  public Object get(String key) {
    return redisTemplate.opsForValue().get(key);
  }

  /** Delete a value from Redis. */
  public void delete(String key) {
    redisTemplate.delete(key);
  }

  /** Check if a key exists in Redis. */
  public boolean exists(String key) {
    return Boolean.TRUE.equals(redisTemplate.hasKey(key));
  }
}
