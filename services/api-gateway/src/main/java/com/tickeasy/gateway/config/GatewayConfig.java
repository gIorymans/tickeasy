package com.tickeasy.gateway.config;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties({
  GatewayAuthProperties.class,
  RateLimitProperties.class,
  WaitingRoomProperties.class
})
public class GatewayConfig {}
