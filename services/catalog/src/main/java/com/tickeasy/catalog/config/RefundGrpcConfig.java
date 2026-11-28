package com.tickeasy.catalog.config;

import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Channels used by organizer refund requests: settlement holds and sales figures. */
@Configuration
public class RefundGrpcConfig {

  /** Lazy channel to Analytics, closed when Catalog stops. */
  @Bean(name = "analyticsChannel", destroyMethod = "shutdown")
  public ManagedChannel analyticsChannel(
      @Value("${tickeasy.catalog.analytics.grpc-target}") String target,
      @Value("${tickeasy.catalog.analytics.grpc-tls-enabled}") boolean tlsEnabled) {
    return build(target, tlsEnabled);
  }

  /** Lazy channel to Booking, closed when Catalog stops. */
  @Bean(name = "bookingChannel", destroyMethod = "shutdown")
  public ManagedChannel bookingChannel(
      @Value("${tickeasy.catalog.booking.grpc-target}") String target,
      @Value("${tickeasy.catalog.booking.grpc-tls-enabled}") boolean tlsEnabled) {
    return build(target, tlsEnabled);
  }

  private ManagedChannel build(String target, boolean tlsEnabled) {
    ManagedChannelBuilder<?> builder = ManagedChannelBuilder.forTarget(target);
    if (tlsEnabled) {
      builder.useTransportSecurity();
    } else {
      builder.usePlaintext();
    }
    return builder.build();
  }
}
