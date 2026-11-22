package com.tickeasy.payment.config;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

@Configuration
@EnableScheduling
@EnableConfigurationProperties({
  PaymentFeeProperties.class,
  PaymentSessionProperties.class,
  FakeProviderProperties.class,
  ZaloPayProperties.class
})
public class PaymentConfig {}
