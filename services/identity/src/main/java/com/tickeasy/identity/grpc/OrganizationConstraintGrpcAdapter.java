package com.tickeasy.identity.grpc;

import com.tickeasy.common.grpc.BaseGrpcClient;
import io.grpc.Status;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Adapter for checking cross-service constraints on organizations via gRPC. Temporary scaffold;
 * fails closed until proto contracts are available in tickeasy-contracts.
 */
@Component
public class OrganizationConstraintGrpcAdapter extends BaseGrpcClient {

  public boolean hasUnfinishedEvents(UUID orgId) {
    return executeGrpc(
        () -> {
          throw Status.UNAVAILABLE
              .withDescription("Catalog service contract is not yet available")
              .asRuntimeException();
        });
  }

  public boolean hasUnsettledPayouts(UUID orgId) {
    return executeGrpc(
        () -> {
          throw Status.UNAVAILABLE
              .withDescription("Settlement service contract is not yet available")
              .asRuntimeException();
        });
  }

  public boolean hasUnpaidDebts(UUID orgId) {
    return executeGrpc(
        () -> {
          throw Status.UNAVAILABLE
              .withDescription("Debt service contract is not yet available")
              .asRuntimeException();
        });
  }
}
