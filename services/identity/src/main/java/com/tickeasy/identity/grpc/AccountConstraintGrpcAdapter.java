package com.tickeasy.identity.grpc;

import com.tickeasy.common.grpc.BaseGrpcClient;
import io.grpc.Status;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Adapter for checking cross-service constraints on accounts via gRPC. Temporary scaffold; fails
 * closed until proto contracts are available in tickeasy-contracts.
 */
@Component
public class AccountConstraintGrpcAdapter extends BaseGrpcClient {

  public boolean hasUpcomingValidTickets(UUID accountId) {
    return executeGrpc(
        () -> {
          throw Status.UNAVAILABLE
              .withDescription("Ticketing service contract is not yet available")
              .asRuntimeException();
        });
  }

  public boolean hasPendingRefunds(UUID accountId) {
    return executeGrpc(
        () -> {
          throw Status.UNAVAILABLE
              .withDescription("Payment service contract is not yet available")
              .asRuntimeException();
        });
  }
}
