package com.tickeasy.common.idempotency.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.idempotency.IdempotencyAspect;
import com.tickeasy.common.idempotency.IdempotencyStore;
import com.tickeasy.common.idempotency.RedisIdempotencyStore;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.autoconfigure.data.redis.RedisAutoConfiguration;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.data.redis.core.StringRedisTemplate;

@AutoConfiguration(after = RedisAutoConfiguration.class)
@ConditionalOnProperty(prefix = "tickeasy.idempotency", name = "enabled", havingValue = "true")
@EnableConfigurationProperties(IdempotencyProperties.class)
public class IdempotencyAutoConfiguration {

  @Bean
  @ConditionalOnMissingBean(IdempotencyStore.class)
  public IdempotencyStore idempotencyStore(StringRedisTemplate redisTemplate) {
    return new RedisIdempotencyStore(redisTemplate);
  }

  @Bean
  @ConditionalOnMissingBean
  public IdempotencyAspect idempotencyAspect(
      IdempotencyStore store, ObjectMapper objectMapper, IdempotencyProperties properties) {
    return new IdempotencyAspect(store, objectMapper, properties);
  }
}
