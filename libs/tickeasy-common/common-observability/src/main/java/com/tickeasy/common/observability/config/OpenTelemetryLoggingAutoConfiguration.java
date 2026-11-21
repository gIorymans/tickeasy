package com.tickeasy.common.observability.config;

import io.opentelemetry.api.OpenTelemetry;
import io.opentelemetry.instrumentation.logback.appender.v1_0.OpenTelemetryAppender;
import org.springframework.boot.actuate.autoconfigure.opentelemetry.OpenTelemetryAutoConfiguration;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.AutoConfigureAfter;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.context.annotation.Bean;

@AutoConfiguration
@AutoConfigureAfter(OpenTelemetryAutoConfiguration.class)
@ConditionalOnClass(OpenTelemetryAppender.class)
@ConditionalOnBean(OpenTelemetry.class)
public class OpenTelemetryLoggingAutoConfiguration {

  @Bean
  OpenTelemetryLogbackInstaller openTelemetryLogbackInstaller(OpenTelemetry openTelemetry) {
    return new OpenTelemetryLogbackInstaller(openTelemetry);
  }

  static final class OpenTelemetryLogbackInstaller {

    OpenTelemetryLogbackInstaller(OpenTelemetry openTelemetry) {
      OpenTelemetryAppender.install(openTelemetry);
    }
  }
}
