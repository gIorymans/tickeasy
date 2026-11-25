package com.tickeasy.identity.grpc;

import com.tickeasy.common.grpc.identity.AccountCheckinOrganizationAccess;
import com.tickeasy.common.grpc.identity.CheckEventCheckinPermissionRequest;
import com.tickeasy.common.grpc.identity.CheckEventCheckinPermissionResponse;
import com.tickeasy.common.grpc.identity.ListAccountCheckinAccessRequest;
import com.tickeasy.common.grpc.identity.ListAccountCheckinAccessResponse;
import com.tickeasy.common.grpc.identity.OrganizationEventAccessGrpc;
import com.tickeasy.common.grpc.identity.RegisterCreatedEventRequest;
import com.tickeasy.common.grpc.identity.RegisterCreatedEventResponse;
import com.tickeasy.common.grpc.identity.ResolveAccessRequest;
import com.tickeasy.common.grpc.identity.ResolveAccessResponse;
import com.tickeasy.identity.service.OrganizationEventAccessService;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import io.grpc.stub.StreamObserver;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/** Internal gRPC boundary for Catalog organization authorization. */
@Service
@RequiredArgsConstructor
@Slf4j
public class OrganizationEventAccessGrpcService
    extends OrganizationEventAccessGrpc.OrganizationEventAccessImplBase {
  private final OrganizationEventAccessService service;

  /** Returns current role and event assignments; malformed IDs fail with INVALID_ARGUMENT. */
  @Override
  public void resolveAccess(
      ResolveAccessRequest request, StreamObserver<ResolveAccessResponse> observer) {
    respond(
        observer,
        () -> {
          var access =
              service
                  .resolveAccess(
                      parseUuid(request.getOrganizationId()), parseUuid(request.getAccountId()))
                  .orElseThrow(
                      () ->
                          Status.PERMISSION_DENIED
                              .withDescription("Organization access denied")
                              .asRuntimeException());
          return ResolveAccessResponse.newBuilder()
              .setRole(access.role())
              .addAllAssignedEventIds(
                  access.assignedEventIds().stream().map(UUID::toString).toList())
              .build();
        });
  }

  /** Registers the manager who created an event; repeats preserve the existing assignment. */
  @Override
  public void registerCreatedEvent(
      RegisterCreatedEventRequest request, StreamObserver<RegisterCreatedEventResponse> observer) {
    respond(
        observer,
        () -> {
          boolean allowed =
              service.registerCreatedEvent(
                  parseUuid(request.getOrganizationId()),
                  parseUuid(request.getAccountId()),
                  parseUuid(request.getEventId()));
          if (!allowed) {
            throw Status.PERMISSION_DENIED
                .withDescription("Event creation access denied")
                .asRuntimeException();
          }
          return RegisterCreatedEventResponse.getDefaultInstance();
        });
  }

  /** Lists all active organization/event check-in scopes for an account. */
  @Override
  public void listAccountCheckinAccess(
      ListAccountCheckinAccessRequest request,
      StreamObserver<ListAccountCheckinAccessResponse> observer) {
    respond(
        observer,
        () -> {
          UUID accountId = parseUuid(request.getAccountId());
          List<OrganizationEventAccessService.CheckinAccess> accesses =
              service.listAccountCheckinAccess(accountId);
          ListAccountCheckinAccessResponse.Builder response =
              ListAccountCheckinAccessResponse.newBuilder();
          for (OrganizationEventAccessService.CheckinAccess access : accesses) {
            response.addAccesses(
                AccountCheckinOrganizationAccess.newBuilder()
                    .setOrganizationId(access.organizationId().toString())
                    .setRole(access.role())
                    .setOrgWide(access.orgWide())
                    .addAllAssignedEventIds(
                        access.assignedEventIds().stream().map(UUID::toString).toList())
                    .build());
          }
          return response.build();
        });
  }

  /** Checks whether an account currently holds check-in permission for a specific event. */
  @Override
  public void checkEventCheckinPermission(
      CheckEventCheckinPermissionRequest request,
      StreamObserver<CheckEventCheckinPermissionResponse> observer) {
    respond(
        observer,
        () -> {
          UUID accountId = parseUuid(request.getAccountId());
          UUID eventId = parseUuid(request.getEventId());
          String rawOrganizationId = request.getOrganizationId();
          UUID organizationId =
              rawOrganizationId == null || rawOrganizationId.isEmpty()
                  ? null
                  : parseUuid(rawOrganizationId);
          OrganizationEventAccessService.CheckinPermission permission =
              service.checkEventCheckinPermission(accountId, eventId, organizationId);
          return CheckEventCheckinPermissionResponse.newBuilder()
              .setAllowed(permission.allowed())
              .setRole(permission.role())
              .build();
        });
  }

  private UUID parseUuid(String value) {
    if (value == null) {
      throw Status.INVALID_ARGUMENT
          .withDescription("Identifiers must use UUID format")
          .asRuntimeException();
    }
    try {
      UUID uuid = UUID.fromString(value);
      if (!uuid.toString().equalsIgnoreCase(value)) {
        throw new IllegalArgumentException("Non-canonical UUID");
      }
      return uuid;
    } catch (IllegalArgumentException ex) {
      throw Status.INVALID_ARGUMENT
          .withDescription("Identifiers must use UUID format")
          .asRuntimeException();
    }
  }

  private <T> void respond(StreamObserver<T> observer, Supplier<T> operation) {
    T response;
    try {
      response = operation.get();
    } catch (StatusRuntimeException ex) {
      observer.onError(ex);
      return;
    } catch (RuntimeException ex) {
      log.error("Organization event authorization failed", ex);
      observer.onError(
          Status.INTERNAL.withDescription("Internal authorization error").asRuntimeException());
      return;
    }
    observer.onNext(response);
    observer.onCompleted();
  }
}
