package com.tickeasy.payment.config;

import java.time.Clock;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

@Configuration
@EnableScheduling
@EnableConfigurationProperties({
  PaymentFeeProperties.class,
  PaymentRefundProperties.class,
  PaymentSessionProperties.class,
  FakeProviderProperties.class,
  ZaloPayProperties.class
})
public class PaymentConfig {

  @Bean
  public Clock clock() {
    return Clock.systemUTC();
  }
}
