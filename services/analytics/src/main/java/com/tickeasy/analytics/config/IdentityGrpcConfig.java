package com.tickeasy.analytics.config;

import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Configures Analytics' internal connection to the organization authorization authority. */
@Configuration
public class IdentityGrpcConfig {
  /** Creates a lazy channel that is closed when Analytics stops. */
  @Bean(name = "identityAuthorizationChannel", destroyMethod = "shutdown")
  public ManagedChannel identityAuthorizationChannel(
      @Value("${tickeasy.analytics.identity.grpc-target}") String target,
      @Value("${tickeasy.analytics.identity.grpc-tls-enabled}") boolean tlsEnabled) {
    ManagedChannelBuilder<?> builder = ManagedChannelBuilder.forTarget(target);
    if (tlsEnabled) {
      builder.useTransportSecurity();
    } else {
      builder.usePlaintext();
    }
    return builder.build();
  }
}
