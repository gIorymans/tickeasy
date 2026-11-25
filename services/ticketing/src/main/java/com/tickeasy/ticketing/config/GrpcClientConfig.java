package com.tickeasy.ticketing.config;

import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Internal gRPC connections of Ticketing: Identity for check-in permissions, Booking for ticket
 * owners, and Catalog for sessions.
 */
@Configuration
public class GrpcClientConfig {

  /** Lazy channel to Identity, closed when Ticketing stops. */
  @Bean(name = "identityChannel", destroyMethod = "shutdown")
  public ManagedChannel identityChannel(
      @Value("${tickeasy.ticketing.identity.grpc-target}") String target,
      @Value("${tickeasy.ticketing.identity.grpc-tls-enabled}") boolean tlsEnabled) {
    return buildChannel(target, tlsEnabled);
  }

  /** Lazy channel to Booking, closed when Ticketing stops. */
  @Bean(name = "bookingChannel", destroyMethod = "shutdown")
  public ManagedChannel bookingChannel(
      @Value("${tickeasy.ticketing.booking.grpc-target}") String target,
      @Value("${tickeasy.ticketing.booking.grpc-tls-enabled}") boolean tlsEnabled) {
    return buildChannel(target, tlsEnabled);
  }

  /** Lazy channel to Catalog, closed when Ticketing stops. */
  @Bean(name = "catalogChannel", destroyMethod = "shutdown")
  public ManagedChannel catalogChannel(
      @Value("${tickeasy.ticketing.catalog.grpc-target}") String target,
      @Value("${tickeasy.ticketing.catalog.grpc-tls-enabled}") boolean tlsEnabled) {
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
