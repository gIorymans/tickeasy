package com.tickeasy.analytics.config;

import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Internal gRPC connections of Analytics to Booking and Catalog services. */
@Configuration
public class InternalGrpcClientConfig {

  /** Lazy channel to Booking, closed when Analytics stops. */
  @Bean(name = "bookingChannel", destroyMethod = "shutdown")
  public ManagedChannel bookingChannel(
      @Value("${tickeasy.analytics.booking.grpc-target}") String target,
      @Value("${tickeasy.analytics.booking.grpc-tls-enabled}") boolean tlsEnabled) {
    return buildChannel(target, tlsEnabled);
  }

  /** Lazy channel to Catalog, closed when Analytics stops. */
  @Bean(name = "catalogChannel", destroyMethod = "shutdown")
  public ManagedChannel catalogChannel(
      @Value("${tickeasy.analytics.catalog.grpc-target}") String target,
      @Value("${tickeasy.analytics.catalog.grpc-tls-enabled}") boolean tlsEnabled) {
    return buildChannel(target, tlsEnabled);
  }

  private ManagedChannel buildChannel(String target, boolean tlsEnabled) {
    ManagedChannelBuilder<?> builder = ManagedChannelBuilder.forTarget(target);
    if (tlsEnabled) {
      builder.useTransportSecurity();
    } else {
      builder.usePlaintext();
    }
    return builder.build();
  }
}
