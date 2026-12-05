package com.tickeasy.booking.config;

import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Internal gRPC connections of Booking to Catalog, Payment and Ticketing. */
@Configuration
public class GrpcClientConfig {

  /** Lazy channel to Payment, closed when Booking stops. */
  @Bean(name = "paymentChannel", destroyMethod = "shutdown")
  public ManagedChannel paymentChannel(
      @Value("${tickeasy.booking.payment.grpc-target}") String target,
      @Value("${tickeasy.booking.payment.grpc-tls-enabled}") boolean tlsEnabled) {
    return buildChannel(target, tlsEnabled);
  }

  /** Lazy channel to Ticketing, closed when Booking stops. */
  @Bean(name = "ticketingChannel", destroyMethod = "shutdown")
  public ManagedChannel ticketingChannel(
      @Value("${tickeasy.booking.ticketing.grpc-target}") String target,
      @Value("${tickeasy.booking.ticketing.grpc-tls-enabled}") boolean tlsEnabled) {
    return buildChannel(target, tlsEnabled);
  }

  /** Lazy channel to Catalog, closed when Booking stops. */
  @Bean(name = "catalogChannel", destroyMethod = "shutdown")
  public ManagedChannel catalogChannel(
      @Value("${tickeasy.booking.catalog.grpc-target}") String target,
      @Value("${tickeasy.booking.catalog.grpc-tls-enabled}") boolean tlsEnabled) {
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
