package com.tickeasy.identity.config;

import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Internal gRPC connections Identity reads organization closure constraints through. */
@Configuration
public class OrganizationConstraintGrpcClientConfig {

  /** Lazy channel to Catalog, closed when Identity stops. */
  @Bean(name = "catalogChannel", destroyMethod = "shutdown")
  public ManagedChannel catalogChannel(
      @Value("${tickeasy.identity.catalog.grpc-target:localhost:9092}") String target,
      @Value("${tickeasy.identity.catalog.grpc-tls-enabled:false}") boolean tlsEnabled) {
    return buildChannel(target, tlsEnabled);
  }

  /** Lazy channel to Analytics, closed when Identity stops. */
  @Bean(name = "analyticsChannel", destroyMethod = "shutdown")
  public ManagedChannel analyticsChannel(
      @Value("${tickeasy.identity.analytics.grpc-target:localhost:9096}") String target,
      @Value("${tickeasy.identity.analytics.grpc-tls-enabled:false}") boolean tlsEnabled) {
    return buildChannel(target, tlsEnabled);
  }

  private static ManagedChannel buildChannel(String target, boolean tlsEnabled) {
    ManagedChannelBuilder<?> builder = ManagedChannelBuilder.forTarget(target);
    if (tlsEnabled) {
      builder.useTransportSecurity();
    } else {
      builder.usePlaintext();
    }
    return builder.build();
  }
}
