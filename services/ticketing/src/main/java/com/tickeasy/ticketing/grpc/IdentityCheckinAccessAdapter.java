package com.tickeasy.ticketing.grpc;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.BaseGrpcClient;
import com.tickeasy.common.grpc.identity.AccountCheckinOrganizationAccess;
import com.tickeasy.common.grpc.identity.CheckEventCheckinPermissionRequest;
import com.tickeasy.common.grpc.identity.CheckEventCheckinPermissionResponse;
import com.tickeasy.common.grpc.identity.ListAccountCheckinAccessRequest;
import com.tickeasy.common.grpc.identity.ListAccountCheckinAccessResponse;
import com.tickeasy.common.grpc.identity.OrganizationEventAccessGrpc;
import com.tickeasy.ticketing.exception.TicketException;
import com.tickeasy.ticketing.model.dto.AccountCheckinAccess;
import com.tickeasy.ticketing.model.dto.CheckinPermission;
import io.grpc.Channel;
import io.grpc.StatusRuntimeException;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Reads live check-in access and event permissions from Identity over gRPC. */
@Slf4j
@Component
public class IdentityCheckinAccessAdapter extends BaseGrpcClient implements CheckinAccessPort {

  private final OrganizationEventAccessGrpc.OrganizationEventAccessBlockingStub stub;
  private final long deadlineMs;

  public IdentityCheckinAccessAdapter(
      @Qualifier("identityChannel") Channel channel,
      @Value("${tickeasy.ticketing.identity.grpc-deadline-ms}") long deadlineMs) {
    if (deadlineMs < 1) {
      throw new IllegalArgumentException("Identity gRPC deadline must be positive");
    }
    this.stub = OrganizationEventAccessGrpc.newBlockingStub(channel);
    this.deadlineMs = deadlineMs;
  }

  @Override
  public List<AccountCheckinAccess> listAccountCheckinAccess(UUID accountId) {
    ListAccountCheckinAccessRequest request =
        ListAccountCheckinAccessRequest.newBuilder().setAccountId(accountId.toString()).build();
    ListAccountCheckinAccessResponse response;
    try {
      response =
          executeGrpc(
              () ->
                  stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                      .listAccountCheckinAccess(request));
    } catch (StatusRuntimeException | BusinessException ex) {
      log.error("Identity ListAccountCheckinAccess failed for account {}", accountId, ex);
      throw new TicketException(ErrorCode.TICKET_IDENTITY_UNAVAILABLE);
    }

    List<AccountCheckinAccess> result = new ArrayList<>(response.getAccessesCount());
    for (AccountCheckinOrganizationAccess access : response.getAccessesList()) {
      UUID organizationId = parseUuid(access.getOrganizationId());
      List<UUID> assignedEventIds =
          access.getAssignedEventIdsList().stream().map(this::parseUuid).toList();
      result.add(
          new AccountCheckinAccess(
              organizationId, access.getRole(), access.getOrgWide(), assignedEventIds));
    }
    return List.copyOf(result);
  }

  @Override
  public CheckinPermission checkEventCheckinPermission(
      UUID accountId, UUID eventId, UUID organizationId) {
    CheckEventCheckinPermissionRequest.Builder builder =
        CheckEventCheckinPermissionRequest.newBuilder()
            .setAccountId(accountId.toString())
            .setEventId(eventId.toString());
    if (organizationId != null) {
      builder.setOrganizationId(organizationId.toString());
    }
    CheckEventCheckinPermissionRequest request = builder.build();
    CheckEventCheckinPermissionResponse response;
    try {
      response =
          executeGrpc(
              () ->
                  stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                      .checkEventCheckinPermission(request));
    } catch (StatusRuntimeException | BusinessException ex) {
      log.error(
          "Identity CheckEventCheckinPermission failed for account {} on event {}",
          accountId,
          eventId,
          ex);
      throw new TicketException(ErrorCode.TICKET_IDENTITY_UNAVAILABLE);
    }
    return new CheckinPermission(response.getAllowed(), response.getRole());
  }

  private UUID parseUuid(String value) {
    try {
      return UUID.fromString(value);
    } catch (IllegalArgumentException ex) {
      log.error("Identity returned a malformed UUID in check-in access response");
      throw new TicketException(ErrorCode.TICKET_IDENTITY_UNAVAILABLE);
    }
  }
}
