package com.tickeasy.identity.grpc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.tickeasy.common.grpc.identity.AccountCheckinOrganizationAccess;
import com.tickeasy.common.grpc.identity.CheckEventCheckinPermissionRequest;
import com.tickeasy.common.grpc.identity.CheckEventCheckinPermissionResponse;
import com.tickeasy.common.grpc.identity.ListAccountCheckinAccessRequest;
import com.tickeasy.common.grpc.identity.ListAccountCheckinAccessResponse;
import com.tickeasy.identity.service.OrganizationEventAccessService;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import io.grpc.stub.StreamObserver;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class OrganizationEventAccessGrpcServiceTest {

  private OrganizationEventAccessService service;
  private OrganizationEventAccessGrpcService grpcService;

  @BeforeEach
  void setUp() {
    service = mock(OrganizationEventAccessService.class);
    grpcService = new OrganizationEventAccessGrpcService(service);
  }

  @Test
  void listAccountCheckinAccessMapsOrganizationScopes() {
    UUID accountId = UUID.randomUUID();
    UUID orgIdOne = UUID.randomUUID();
    UUID orgIdTwo = UUID.randomUUID();
    UUID eventId = UUID.randomUUID();

    when(service.listAccountCheckinAccess(accountId))
        .thenReturn(
            List.of(
                new OrganizationEventAccessService.CheckinAccess(
                    orgIdOne, "ORG_MANAGER", true, List.of()),
                new OrganizationEventAccessService.CheckinAccess(
                    orgIdTwo, "EVENT_MANAGER", false, List.of(eventId))));

    RecordingObserver<ListAccountCheckinAccessResponse> observer = new RecordingObserver<>();
    grpcService.listAccountCheckinAccess(
        ListAccountCheckinAccessRequest.newBuilder().setAccountId(accountId.toString()).build(),
        observer);

    assertThat(observer.error).isNull();
    assertThat(observer.completed).isTrue();
    assertThat(observer.value.getAccessesList())
        .containsExactly(
            AccountCheckinOrganizationAccess.newBuilder()
                .setOrganizationId(orgIdOne.toString())
                .setRole("ORG_MANAGER")
                .setOrgWide(true)
                .build(),
            AccountCheckinOrganizationAccess.newBuilder()
                .setOrganizationId(orgIdTwo.toString())
                .setRole("EVENT_MANAGER")
                .setOrgWide(false)
                .addAssignedEventIds(eventId.toString())
                .build());
  }

  @Test
  void checkEventCheckinPermissionForwardsOptionalOrganizationId() {
    UUID accountId = UUID.randomUUID();
    UUID eventId = UUID.randomUUID();
    UUID organizationId = UUID.randomUUID();

    when(service.checkEventCheckinPermission(accountId, eventId, organizationId))
        .thenReturn(OrganizationEventAccessService.CheckinPermission.allow("ORG_MANAGER"));
    when(service.checkEventCheckinPermission(accountId, eventId, null))
        .thenReturn(OrganizationEventAccessService.CheckinPermission.denied());

    RecordingObserver<CheckEventCheckinPermissionResponse> allowedObserver =
        new RecordingObserver<>();
    grpcService.checkEventCheckinPermission(
        CheckEventCheckinPermissionRequest.newBuilder()
            .setAccountId(accountId.toString())
            .setEventId(eventId.toString())
            .setOrganizationId(organizationId.toString())
            .build(),
        allowedObserver);

    assertThat(allowedObserver.error).isNull();
    assertThat(allowedObserver.value.getAllowed()).isTrue();
    assertThat(allowedObserver.value.getRole()).isEqualTo("ORG_MANAGER");

    RecordingObserver<CheckEventCheckinPermissionResponse> deniedObserver =
        new RecordingObserver<>();
    grpcService.checkEventCheckinPermission(
        CheckEventCheckinPermissionRequest.newBuilder()
            .setAccountId(accountId.toString())
            .setEventId(eventId.toString())
            .build(),
        deniedObserver);

    assertThat(deniedObserver.error).isNull();
    assertThat(deniedObserver.value.getAllowed()).isFalse();
    assertThat(deniedObserver.value.getRole()).isEmpty();
  }

  @Test
  void malformedUuidFailsWithInvalidArgument() {
    RecordingObserver<ListAccountCheckinAccessResponse> listObserver = new RecordingObserver<>();
    grpcService.listAccountCheckinAccess(
        ListAccountCheckinAccessRequest.newBuilder().setAccountId("not-a-uuid").build(),
        listObserver);

    assertInvalidArgument(listObserver.error);

    RecordingObserver<CheckEventCheckinPermissionResponse> permissionObserver =
        new RecordingObserver<>();
    grpcService.checkEventCheckinPermission(
        CheckEventCheckinPermissionRequest.newBuilder()
            .setAccountId(UUID.randomUUID().toString())
            .setEventId(UUID.randomUUID().toString())
            .setOrganizationId("1-2-3-4-5")
            .build(),
        permissionObserver);

    assertInvalidArgument(permissionObserver.error);
    verifyNoInteractions(service);
  }

  private void assertInvalidArgument(Throwable error) {
    assertThat(error).isInstanceOf(StatusRuntimeException.class);
    StatusRuntimeException statusException = (StatusRuntimeException) error;
    assertThat(statusException.getStatus().getCode()).isEqualTo(Status.Code.INVALID_ARGUMENT);
  }

  private static final class RecordingObserver<T> implements StreamObserver<T> {
    private T value;
    private Throwable error;
    private boolean completed;

    @Override
    public void onNext(T value) {
      this.value = value;
    }

    @Override
    public void onError(Throwable throwable) {
      this.error = throwable;
    }

    @Override
    public void onCompleted() {
      this.completed = true;
    }
  }
}
