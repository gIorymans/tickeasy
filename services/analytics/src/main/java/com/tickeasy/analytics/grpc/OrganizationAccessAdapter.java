package com.tickeasy.analytics.grpc;

import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.BaseGrpcClient;
import com.tickeasy.common.grpc.identity.OrganizationEventAccessGrpc;
import com.tickeasy.common.grpc.identity.ResolveAccessRequest;
import io.grpc.Channel;
import io.grpc.StatusRuntimeException;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Resolves the caller's current organization role without trusting stale JWT roles. */
@Component
@Slf4j
public class OrganizationAccessAdapter extends BaseGrpcClient {
  private final OrganizationEventAccessGrpc.OrganizationEventAccessBlockingStub stub;
  private final long deadlineMs;

  /** Creates the authorization adapter with a bounded deadline for each RPC. */
  public OrganizationAccessAdapter(
      @Qualifier("identityAuthorizationChannel") Channel channel,
      @Value("${tickeasy.analytics.identity.grpc-deadline-ms}") long deadlineMs) {
    if (deadlineMs < 1) {
      throw new IllegalArgumentException("Identity gRPC deadline must be positive");
    }
    this.stub = OrganizationEventAccessGrpc.newBlockingStub(channel);
    this.deadlineMs = deadlineMs;
  }

  /**
   * Returns the active member's role, or null when Identity reports a role this version does not
   * know, which grants nothing.
   *
   * @throws BusinessException {@code FORBIDDEN} if the account is not an active member, {@code
   *     ANALYTICS_IDENTITY_UNAVAILABLE} if Identity cannot answer
   */
  public UserRole resolveRole(UUID organizationId, UUID accountId) {
    try {
      var response =
          executeGrpc(
              () ->
                  stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                      .resolveAccess(
                          ResolveAccessRequest.newBuilder()
                              .setOrganizationId(organizationId.toString())
                              .setAccountId(accountId.toString())
                              .build()));
      return UserRole.fromCode(response.getRole()).orElse(null);
    } catch (StatusRuntimeException exception) {
      switch (exception.getStatus().getCode()) {
        case PERMISSION_DENIED, UNAUTHENTICATED -> throw new BusinessException(ErrorCode.FORBIDDEN);
        default -> {
          log.error("Identity organization authorization RPC failed", exception);
          throw new BusinessException(ErrorCode.ANALYTICS_IDENTITY_UNAVAILABLE);
        }
      }
    }
  }
}
