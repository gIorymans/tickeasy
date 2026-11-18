package com.tickeasy.payment.config;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties({
  PaymentFeeProperties.class,
  PaymentSessionProperties.class,
  FakeProviderProperties.class
})
public class PaymentConfig {}
