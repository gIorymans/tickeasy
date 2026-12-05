package com.tickeasy.identity.config;

import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Internal gRPC connections Identity reads an account's purchases through. */
@Configuration
public class PurchaseGrpcClientConfig {

  /** Lazy channel to Booking, closed when Identity stops. */
  @Bean(name = "bookingChannel", destroyMethod = "shutdown")
  public ManagedChannel bookingChannel(
      @Value("${tickeasy.identity.booking.grpc-target:localhost:9093}") String target,
      @Value("${tickeasy.identity.booking.grpc-tls-enabled:false}") boolean tlsEnabled) {
    return buildChannel(target, tlsEnabled);
  }

  /** Lazy channel to Ticketing, closed when Identity stops. */
  @Bean(name = "ticketingChannel", destroyMethod = "shutdown")
  public ManagedChannel ticketingChannel(
      @Value("${tickeasy.identity.ticketing.grpc-target:localhost:9095}") String target,
      @Value("${tickeasy.identity.ticketing.grpc-tls-enabled:false}") boolean tlsEnabled) {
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
