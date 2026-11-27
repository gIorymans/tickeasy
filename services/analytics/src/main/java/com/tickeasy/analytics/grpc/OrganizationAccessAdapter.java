package com.tickeasy.analytics.grpc;

import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.BaseGrpcClient;
import com.tickeasy.common.grpc.identity.OrganizationEventAccessGrpc;
import com.tickeasy.common.grpc.identity.ResolveAccessRequest;
import com.tickeasy.common.grpc.identity.ResolveAccessResponse;
import io.grpc.Channel;
import io.grpc.StatusRuntimeException;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
@Slf4j
public class OrganizationAccessAdapter extends BaseGrpcClient implements OrganizationAccessPort {
  private final OrganizationEventAccessGrpc.OrganizationEventAccessBlockingStub stub;
  private final long deadlineMs;

  public OrganizationAccessAdapter(
      @Qualifier("identityAuthorizationChannel") Channel channel,
      @Value("${tickeasy.analytics.identity.grpc-deadline-ms}") long deadlineMs) {
    if (deadlineMs < 1) {
      throw new IllegalArgumentException("Identity gRPC deadline must be positive");
    }
    this.stub = OrganizationEventAccessGrpc.newBlockingStub(channel);
    this.deadlineMs = deadlineMs;
  }

  public UserRole resolveRole(UUID organizationId, UUID accountId) {
    return resolveAccess(organizationId, accountId).role();
  }

  @Override
  public OrganizationAccess resolveAccess(UUID organizationId, UUID accountId) {
    ResolveAccessRequest request =
        ResolveAccessRequest.newBuilder()
            .setOrganizationId(organizationId.toString())
            .setAccountId(accountId.toString())
            .build();
    ResolveAccessResponse response;
    try {
      response =
          executeGrpc(
              () ->
                  stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS).resolveAccess(request));
    } catch (StatusRuntimeException exception) {
      switch (exception.getStatus().getCode()) {
        case PERMISSION_DENIED, UNAUTHENTICATED -> throw new BusinessException(ErrorCode.FORBIDDEN);
        default -> {
          log.error("Identity organization authorization RPC failed", exception);
          throw new BusinessException(ErrorCode.ANALYTICS_IDENTITY_UNAVAILABLE);
        }
      }
    } catch (BusinessException exception) {
      ErrorCode code = exception.getErrorCode();
      if (code == ErrorCode.FORBIDDEN || code == ErrorCode.UNAUTHORIZED) {
        throw new BusinessException(ErrorCode.FORBIDDEN);
      }
      log.error("Identity organization authorization RPC rejected with {}", code);
      throw new BusinessException(ErrorCode.ANALYTICS_IDENTITY_UNAVAILABLE);
    }

    Set<UUID> assignedEventIds;
    try {
      assignedEventIds =
          response.getAssignedEventIdsList().stream()
              .map(UUID::fromString)
              .collect(Collectors.toUnmodifiableSet());
    } catch (IllegalArgumentException exception) {
      log.error("Identity returned a malformed assigned event UUID in ResolveAccess response");
      throw new BusinessException(ErrorCode.ANALYTICS_IDENTITY_UNAVAILABLE);
    }

    UserRole role = UserRole.fromCode(response.getRole()).orElse(null);
    return new OrganizationAccess(role, assignedEventIds);
  }
}
