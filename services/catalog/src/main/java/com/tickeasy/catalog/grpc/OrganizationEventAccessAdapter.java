package com.tickeasy.catalog.grpc;

import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.BaseGrpcClient;
import com.tickeasy.common.grpc.identity.OrganizationEventAccessGrpc;
import com.tickeasy.common.grpc.identity.RegisterCreatedEventRequest;
import com.tickeasy.common.grpc.identity.ResolveAccessRequest;
import io.grpc.Channel;
import io.grpc.StatusRuntimeException;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Resolves current membership and event assignments without trusting stale JWT roles. */
@Component
@Slf4j
public class OrganizationEventAccessAdapter extends BaseGrpcClient {
  private final OrganizationEventAccessGrpc.OrganizationEventAccessBlockingStub stub;
  private final long deadlineMs;

  /** Creates the authorization adapter with a bounded deadline for each RPC. */
  public OrganizationEventAccessAdapter(
      @Qualifier("identityAuthorizationChannel") Channel channel,
      @Value("${tickeasy.catalog.identity.grpc-deadline-ms}") long deadlineMs) {
    if (deadlineMs < 1) {
      throw new IllegalArgumentException("Identity gRPC deadline must be positive");
    }
    this.stub = OrganizationEventAccessGrpc.newBlockingStub(channel);
    this.deadlineMs = deadlineMs;
  }

  /** Returns active organization access; denies access when Identity cannot verify it. */
  public Access resolve(UUID organizationId, UUID accountId) {
    var response =
        call(
            () ->
                stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                    .resolveAccess(
                        ResolveAccessRequest.newBuilder()
                            .setOrganizationId(organizationId.toString())
                            .setAccountId(accountId.toString())
                            .build()));
    try {
      return new Access(
          UserRole.fromCode(response.getRole()).orElse(null),
          response.getAssignedEventIdsList().stream()
              .map(UUID::fromString)
              .collect(Collectors.toUnmodifiableSet()));
    } catch (IllegalArgumentException exception) {
      log.error("Identity returned invalid event assignment identifiers", exception);
      throw new BusinessException(ErrorCode.CATALOG_IDENTITY_UNAVAILABLE);
    }
  }

  /** Idempotently assigns a new draft to its creator after validating active membership again. */
  public void registerCreatedEvent(UUID organizationId, UUID accountId, UUID eventId) {
    call(
        () ->
            stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                .registerCreatedEvent(
                    RegisterCreatedEventRequest.newBuilder()
                        .setOrganizationId(organizationId.toString())
                        .setAccountId(accountId.toString())
                        .setEventId(eventId.toString())
                        .build()));
  }

  private <T> T call(Supplier<T> action) {
    try {
      return executeGrpc(action);
    } catch (StatusRuntimeException exception) {
      switch (exception.getStatus().getCode()) {
        case PERMISSION_DENIED, UNAUTHENTICATED -> throw new BusinessException(ErrorCode.FORBIDDEN);
        default -> {
          log.error("Identity organization authorization RPC failed", exception);
          throw new BusinessException(ErrorCode.CATALOG_IDENTITY_UNAVAILABLE);
        }
      }
    }
  }

  /**
   * Current role and event assignments returned by the Identity authority. The role is null when
   * Identity reports a code this version does not know, which grants nothing.
   */
  public record Access(UserRole role, Set<UUID> assignedEventIds) {
    public boolean isOrganizationMember() {
      return role == UserRole.ORG_MANAGER
          || role == UserRole.EVENT_MANAGER
          || role == UserRole.CHECKIN_STAFF;
    }

    public boolean isOrganizationManager() {
      return role == UserRole.ORG_MANAGER;
    }

    /** Managers of the organization or of events may change event content. */
    public boolean canWrite() {
      return role == UserRole.ORG_MANAGER || role == UserRole.EVENT_MANAGER;
    }

    /** The organization manager sees every event; others only the events assigned to them. */
    public boolean canAccessEvent(UUID eventId) {
      return isOrganizationManager() || assignedEventIds.contains(eventId);
    }
  }
}
