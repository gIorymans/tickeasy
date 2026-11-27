package com.tickeasy.analytics.config;

import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class AnalyticsClockConfig {

  @Bean
  public Clock analyticsClock() {
    return Clock.systemUTC();
  }
}
