package com.tickeasy.ticketing.grpc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.identity.AccountCheckinOrganizationAccess;
import com.tickeasy.common.grpc.identity.CheckEventCheckinPermissionRequest;
import com.tickeasy.common.grpc.identity.CheckEventCheckinPermissionResponse;
import com.tickeasy.common.grpc.identity.ListAccountCheckinAccessResponse;
import com.tickeasy.common.grpc.identity.OrganizationEventAccessGrpc;
import com.tickeasy.ticketing.exception.TicketException;
import com.tickeasy.ticketing.model.dto.AccountCheckinAccess;
import com.tickeasy.ticketing.model.dto.CheckinPermission;
import io.grpc.Status;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class IdentityCheckinAccessAdapterTest {

  private static final UUID ACCOUNT_ID = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  private static final UUID ORG_ID = UUID.fromString("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
  private static final UUID EVENT_ID = UUID.fromString("cccccccc-cccc-4ccc-8ccc-cccccccccccc");

  private ListAccountCheckinAccessResponse listResponse;
  private CheckEventCheckinPermissionResponse permissionResponse;
  private CheckEventCheckinPermissionRequest lastPermissionRequest;
  private Status failWith;
  private IdentityCheckinAccessAdapter adapter;

  @BeforeEach
  void setUp() {
    listResponse = ListAccountCheckinAccessResponse.getDefaultInstance();
    permissionResponse = CheckEventCheckinPermissionResponse.getDefaultInstance();
    lastPermissionRequest = null;
    failWith = null;
    InMemoryUnaryChannel channel = new InMemoryUnaryChannel(this::dispatch);
    adapter = new IdentityCheckinAccessAdapter(channel, 3000L);
  }

  private Object dispatch(String fullMethodName, Object request) {
    if (fullMethodName.equals(
        OrganizationEventAccessGrpc.getCheckEventCheckinPermissionMethod().getFullMethodName())) {
      lastPermissionRequest = (CheckEventCheckinPermissionRequest) request;
    }
    if (failWith != null) {
      throw failWith.asRuntimeException();
    }
    if (fullMethodName.equals(
        OrganizationEventAccessGrpc.getListAccountCheckinAccessMethod().getFullMethodName())) {
      return listResponse;
    }
    if (fullMethodName.equals(
        OrganizationEventAccessGrpc.getCheckEventCheckinPermissionMethod().getFullMethodName())) {
      return permissionResponse;
    }
    throw Status.UNIMPLEMENTED.withDescription(fullMethodName).asRuntimeException();
  }

  @Test
  void listAccountCheckinAccessMapsOrgWideAndAssignedEvents() {
    listResponse =
        ListAccountCheckinAccessResponse.newBuilder()
            .addAccesses(
                AccountCheckinOrganizationAccess.newBuilder()
                    .setOrganizationId(ORG_ID.toString())
                    .setRole("CHECKIN_STAFF")
                    .setOrgWide(false)
                    .addAssignedEventIds(EVENT_ID.toString())
                    .build())
            .build();

    List<AccountCheckinAccess> accesses = adapter.listAccountCheckinAccess(ACCOUNT_ID);

    assertThat(accesses).hasSize(1);
    assertThat(accesses.get(0).organizationId()).isEqualTo(ORG_ID);
    assertThat(accesses.get(0).role()).isEqualTo("CHECKIN_STAFF");
    assertThat(accesses.get(0).orgWide()).isFalse();
    assertThat(accesses.get(0).assignedEventIds()).containsExactly(EVENT_ID);
  }

  @Test
  void checkEventCheckinPermissionForwardsOrganizationIdAndMapsResponse() {
    permissionResponse =
        CheckEventCheckinPermissionResponse.newBuilder()
            .setAllowed(true)
            .setRole("ORG_MANAGER")
            .build();

    CheckinPermission permission =
        adapter.checkEventCheckinPermission(ACCOUNT_ID, EVENT_ID, ORG_ID);

    assertThat(permission.allowed()).isTrue();
    assertThat(permission.role()).isEqualTo("ORG_MANAGER");
    assertThat(lastPermissionRequest.getOrganizationId()).isEqualTo(ORG_ID.toString());
  }

  @Test
  void translatesIdentityGrpcFailureToTicketIdentityUnavailable() {
    failWith = Status.UNAVAILABLE.withDescription("identity down");

    assertThatThrownBy(() -> adapter.checkEventCheckinPermission(ACCOUNT_ID, EVENT_ID, null))
        .isInstanceOf(TicketException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.TICKET_IDENTITY_UNAVAILABLE);
  }
}
