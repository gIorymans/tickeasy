package com.tickeasy.common.redis.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.lang.reflect.Proxy;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.SetOperations;
import org.springframework.data.redis.core.ValueOperations;

class RedisServiceTest {

  private RedisService redisService;
  private Map<String, Object> storage;
  private Map<String, Long> expires;
  private Map<String, Set<Object>> setStorage;

  @BeforeEach
  void setUp() {
    storage = new HashMap<>();
    expires = new HashMap<>();
    setStorage = new HashMap<>();

    @SuppressWarnings("unchecked")
    ValueOperations<String, Object> valueOps =
        (ValueOperations<String, Object>)
            Proxy.newProxyInstance(
                ValueOperations.class.getClassLoader(),
                new Class<?>[] {ValueOperations.class},
                (proxy, method, args) -> {
                  String name = method.getName();
                  if ("set".equals(name)) {
                    storage.put((String) args[0], args[1]);
                    if (args.length > 3) {
                      TimeUnit unit = (TimeUnit) args[3];
                      expires.put((String) args[0], unit.toSeconds(((Number) args[2]).longValue()));
                    } else if (args.length > 2) {
                      expires.put((String) args[0], ((Number) args[2]).longValue());
                    }
                    return null;
                  } else if ("get".equals(name)) {
                    return storage.get((String) args[0]);
                  } else if ("getAndDelete".equals(name)) {
                    return storage.remove((String) args[0]);
                  } else if ("increment".equals(name)) {
                    String k = (String) args[0];
                    long delta = args.length > 1 ? ((Number) args[1]).longValue() : 1L;
                    long curr = storage.containsKey(k) ? ((Number) storage.get(k)).longValue() : 0L;
                    long next = curr + delta;
                    storage.put(k, next);
                    return next;
                  }
                  return null;
                });

    @SuppressWarnings("unchecked")
    SetOperations<String, Object> setOps =
        (SetOperations<String, Object>)
            Proxy.newProxyInstance(
                SetOperations.class.getClassLoader(),
                new Class<?>[] {SetOperations.class},
                (proxy, method, args) -> {
                  String name = method.getName();
                  String k = (String) args[0];
                  if ("members".equals(name)) {
                    return setStorage.getOrDefault(k, Set.of());
                  }
                  Object[] values = (Object[]) args[1];
                  if ("add".equals(name)) {
                    Set<Object> set = setStorage.computeIfAbsent(k, key -> new HashSet<>());
                    long added = 0;
                    for (Object v : values) {
                      if (set.add(v)) {
                        added++;
                      }
                    }
                    return added;
                  } else if ("remove".equals(name)) {
                    Set<Object> set = setStorage.get(k);
                    if (set == null) {
                      return 0L;
                    }
                    long removed = 0;
                    for (Object v : values) {
                      if (set.remove(v)) {
                        removed++;
                      }
                    }
                    return removed;
                  }
                  return null;
                });

    RedisTemplate<String, Object> stubTemplate =
        new RedisTemplate<>() {
          @Override
          public ValueOperations<String, Object> opsForValue() {
            return valueOps;
          }

          @Override
          public SetOperations<String, Object> opsForSet() {
            return setOps;
          }

          @Override
          public Boolean delete(String key) {
            boolean removed = storage.remove(key) != null;
            expires.remove(key);
            setStorage.remove(key);
            return removed;
          }

          @Override
          public Boolean hasKey(String key) {
            return storage.containsKey(key) || setStorage.containsKey(key);
          }

          @Override
          public Boolean expire(String key, long timeout, TimeUnit unit) {
            expires.put(key, unit.toSeconds(timeout));
            return Boolean.TRUE;
          }

          @Override
          public Long getExpire(String key) {
            return expires.getOrDefault(key, -1L);
          }

          @Override
          public Long getExpire(String key, TimeUnit unit) {
            Long exp = expires.get(key);
            if (exp == null) {
              return -1L;
            }
            return unit.convert(exp, TimeUnit.SECONDS);
          }
        };

    redisService = new RedisService(stubTemplate);
  }

  @Test
  void setAndGet_storesValue() {
    redisService.set("key1", "val1");
    assertThat(redisService.get("key1")).isEqualTo("val1");
  }

  @Test
  void setWithTTL_storesValueAndExpiration() {
    redisService.setWithTTL("key2", "val2", 15, TimeUnit.MINUTES);
    assertThat(redisService.get("key2")).isEqualTo("val2");
    assertThat(redisService.getExpire("key2")).isEqualTo(900L);
  }

  @Test
  void existsAndDelete_operatesCorrectly() {
    redisService.set("key3", "val3");
    assertThat(redisService.exists("key3")).isTrue();

    redisService.delete("key3");
    assertThat(redisService.exists("key3")).isFalse();
  }

  @Test
  void increment_incrementsByOneAndDelta() {
    Long count1 = redisService.increment("counter");
    assertThat(count1).isEqualTo(1L);

    Long count2 = redisService.increment("counter", 4L);
    assertThat(count2).isEqualTo(5L);
  }

  @Test
  void expireAndGetExpire_tracksTtl() {
    redisService.set("key4", "val4");
    Boolean expired = redisService.expire("key4", 300, TimeUnit.SECONDS);

    assertThat(expired).isTrue();
    assertThat(redisService.getExpire("key4")).isEqualTo(300L);
    assertThat(redisService.getExpire("key4", TimeUnit.MINUTES)).isEqualTo(5L);
  }

  @Test
  void getAndDelete_returnsOldValueAndDeletesKey() {
    redisService.set("key5", "val5");
    Object oldVal = redisService.getAndDelete("key5");

    assertThat(oldVal).isEqualTo("val5");
    assertThat(redisService.get("key5")).isNull();
  }

  @Test
  void setOperations_addsRemovesAndReturnsMembers() {
    Long added = redisService.sAdd("user-rts", "token1", "token2");
    assertThat(added).isEqualTo(2L);

    Set<Object> members = redisService.sMembers("user-rts");
    assertThat(members).containsExactlyInAnyOrder("token1", "token2");

    Long removed = redisService.sRem("user-rts", "token1");
    assertThat(removed).isEqualTo(1L);

    Set<Object> remaining = redisService.sMembers("user-rts");
    assertThat(remaining).containsExactly("token2");
  }
}
