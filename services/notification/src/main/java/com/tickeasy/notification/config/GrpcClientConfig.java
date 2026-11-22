package com.tickeasy.notification.config;

import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Internal gRPC connections of Notification: Identity for access, Booking for order owners. */
@Configuration
public class GrpcClientConfig {

  /** Lazy channel to Identity, closed when Notification stops. */
  @Bean(name = "identityAuthorizationChannel", destroyMethod = "shutdown")
  public ManagedChannel identityAuthorizationChannel(
      @Value("${tickeasy.notification.identity.grpc-target}") String target,
      @Value("${tickeasy.notification.identity.grpc-tls-enabled}") boolean tlsEnabled) {
    return buildChannel(target, tlsEnabled);
  }

  /** Lazy channel to Booking, closed when Notification stops. */
  @Bean(name = "bookingChannel", destroyMethod = "shutdown")
  public ManagedChannel bookingChannel(
      @Value("${tickeasy.notification.booking.grpc-target}") String target,
      @Value("${tickeasy.notification.booking.grpc-tls-enabled}") boolean tlsEnabled) {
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
