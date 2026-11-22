package com.tickeasy.common.redis.config;

import io.lettuce.core.tracing.MicrometerTracing;
import io.micrometer.observation.ObservationRegistry;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.boot.autoconfigure.data.redis.ClientResourcesBuilderCustomizer;
import org.springframework.boot.autoconfigure.data.redis.RedisAutoConfiguration;
import org.springframework.context.annotation.Bean;

/** Emits one span per Redis command so traces show the Redis hop (visible in SigNoz). */
@AutoConfiguration(
    before = RedisAutoConfiguration.class,
    afterName =
        "org.springframework.boot.actuate.autoconfigure.observation.ObservationAutoConfiguration")
@ConditionalOnClass({MicrometerTracing.class, ObservationRegistry.class})
@ConditionalOnBean(ObservationRegistry.class)
public class RedisTracingConfig {

  @Bean
  ClientResourcesBuilderCustomizer lettuceTracingCustomizer(ObservationRegistry registry) {
    return builder -> builder.tracing(new MicrometerTracing(registry, "redis"));
  }
}
