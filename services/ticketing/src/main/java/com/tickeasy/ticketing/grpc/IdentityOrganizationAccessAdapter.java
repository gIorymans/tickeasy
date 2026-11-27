package com.tickeasy.ticketing.grpc;

import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.BaseGrpcClient;
import com.tickeasy.common.grpc.identity.OrganizationEventAccessGrpc;
import com.tickeasy.common.grpc.identity.ResolveAccessRequest;
import com.tickeasy.common.grpc.identity.ResolveAccessResponse;
import com.tickeasy.ticketing.exception.TicketException;
import com.tickeasy.ticketing.model.dto.OrganizationAccess;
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

@Slf4j
@Component
public class IdentityOrganizationAccessAdapter extends BaseGrpcClient
    implements OrganizationAccessPort {

  private final OrganizationEventAccessGrpc.OrganizationEventAccessBlockingStub stub;
  private final long deadlineMs;

  public IdentityOrganizationAccessAdapter(
      @Qualifier("identityChannel") Channel channel,
      @Value("${tickeasy.ticketing.identity.grpc-deadline-ms}") long deadlineMs) {
    if (deadlineMs < 1) {
      throw new IllegalArgumentException("Identity gRPC deadline must be positive");
    }
    this.stub = OrganizationEventAccessGrpc.newBlockingStub(channel);
    this.deadlineMs = deadlineMs;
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
    } catch (StatusRuntimeException ex) {
      switch (ex.getStatus().getCode()) {
        case PERMISSION_DENIED, UNAUTHENTICATED -> throw new TicketException(ErrorCode.FORBIDDEN);
        default -> {
          log.error(
              "Identity ResolveAccess failed for organization {} and account {}",
              organizationId,
              accountId,
              ex);
          throw new TicketException(ErrorCode.TICKET_IDENTITY_UNAVAILABLE);
        }
      }
    } catch (BusinessException ex) {
      ErrorCode code = ex.getErrorCode();
      if (code == ErrorCode.FORBIDDEN || code == ErrorCode.UNAUTHORIZED) {
        throw new TicketException(ErrorCode.FORBIDDEN);
      }
      log.error(
          "Identity ResolveAccess rejected organization {} and account {} with {}",
          organizationId,
          accountId,
          code);
      throw new TicketException(ErrorCode.TICKET_IDENTITY_UNAVAILABLE);
    }

    Set<UUID> assignedEventIds;
    try {
      assignedEventIds =
          response.getAssignedEventIdsList().stream()
              .map(UUID::fromString)
              .collect(Collectors.toUnmodifiableSet());
    } catch (IllegalArgumentException ex) {
      log.error("Identity returned a malformed assigned event UUID in ResolveAccess response");
      throw new TicketException(ErrorCode.TICKET_IDENTITY_UNAVAILABLE);
    }
    UserRole role = UserRole.fromCode(response.getRole()).orElse(null);
    return new OrganizationAccess(role, assignedEventIds);
  }
}
