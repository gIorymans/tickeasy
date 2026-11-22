package com.tickeasy.notification.grpc;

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

/** Resolves the current membership of an organizer, because the token role may be stale. */
@Slf4j
@Component
public class OrganizationAccessAdapter extends BaseGrpcClient {

  private final OrganizationEventAccessGrpc.OrganizationEventAccessBlockingStub stub;
  private final long deadlineMs;

  public OrganizationAccessAdapter(
      @Qualifier("identityAuthorizationChannel") Channel channel,
      @Value("${tickeasy.notification.identity.grpc-deadline-ms}") long deadlineMs) {
    if (deadlineMs < 1) {
      throw new IllegalArgumentException("Identity gRPC deadline must be positive");
    }
    this.stub = OrganizationEventAccessGrpc.newBlockingStub(channel);
    this.deadlineMs = deadlineMs;
  }

  /**
   * Returns the current role and event assignments of the account in the organization.
   *
   * @throws BusinessException {@code FORBIDDEN} when Identity denies access, {@code
   *     NOTIFICATION_IDENTITY_UNAVAILABLE} when it cannot answer
   */
  public Access resolve(UUID organizationId, UUID accountId) {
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
    } catch (StatusRuntimeException ex) {
      switch (ex.getStatus().getCode()) {
        case PERMISSION_DENIED, UNAUTHENTICATED -> throw new BusinessException(ErrorCode.FORBIDDEN);
        default -> {
          log.error("Identity ResolveAccess failed", ex);
          throw new BusinessException(ErrorCode.NOTIFICATION_IDENTITY_UNAVAILABLE);
        }
      }
    }
    Set<UUID> assigned;
    try {
      assigned =
          response.getAssignedEventIdsList().stream()
              .map(UUID::fromString)
              .collect(Collectors.toUnmodifiableSet());
    } catch (IllegalArgumentException ex) {
      log.error("Identity returned a malformed event identifier");
      throw new BusinessException(ErrorCode.NOTIFICATION_IDENTITY_UNAVAILABLE);
    }
    return new Access(UserRole.fromCode(response.getRole()).orElse(null), assigned);
  }

  /** Current role (null when unknown, which grants nothing) and assigned event ids. */
  public record Access(UserRole role, Set<UUID> assignedEventIds) {

    /** Only managers broadcast; check-in staff never do. */
    public boolean canBroadcast() {
      return role == UserRole.ORG_MANAGER || role == UserRole.EVENT_MANAGER;
    }

    /** The organization manager sees every event; others only the events assigned to them. */
    public boolean canAccessEvent(UUID eventId) {
      return role == UserRole.ORG_MANAGER || assignedEventIds.contains(eventId);
    }
  }
}
