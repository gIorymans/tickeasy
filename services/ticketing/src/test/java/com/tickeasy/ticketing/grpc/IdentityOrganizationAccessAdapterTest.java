package com.tickeasy.ticketing.grpc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.ErrorMappingInterceptor;
import com.tickeasy.common.grpc.identity.OrganizationEventAccessGrpc;
import com.tickeasy.common.grpc.identity.ResolveAccessRequest;
import com.tickeasy.common.grpc.identity.ResolveAccessResponse;
import com.tickeasy.ticketing.exception.TicketException;
import com.tickeasy.ticketing.model.dto.OrganizationAccess;
import io.grpc.Metadata;
import io.grpc.Status;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class IdentityOrganizationAccessAdapterTest {

  private static final UUID ORG_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID ACCOUNT_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID EVENT_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");

  private ResolveAccessRequest capturedRequest;
  private ResolveAccessResponse response;
  private RuntimeException failure;
  private IdentityOrganizationAccessAdapter adapter;

  @BeforeEach
  void setUp() {
    capturedRequest = null;
    response = ResolveAccessResponse.getDefaultInstance();
    failure = null;
    InMemoryUnaryChannel channel = new InMemoryUnaryChannel(this::dispatch);
    adapter = new IdentityOrganizationAccessAdapter(channel, 3000L);
  }

  private Object dispatch(String fullMethodName, Object request) {
    if (fullMethodName.equals(
        OrganizationEventAccessGrpc.getResolveAccessMethod().getFullMethodName())) {
      capturedRequest = (ResolveAccessRequest) request;
      if (failure != null) {
        throw failure;
      }
      return response;
    }
    throw Status.UNIMPLEMENTED.withDescription(fullMethodName).asRuntimeException();
  }

  @Test
  void resolveAccessMapsRoleAndAssignedEventIds() {
    response =
        ResolveAccessResponse.newBuilder()
            .setRole("EVENT_MANAGER")
            .addAssignedEventIds(EVENT_ID.toString())
            .build();

    OrganizationAccess access = adapter.resolveAccess(ORG_ID, ACCOUNT_ID);

    assertThat(capturedRequest.getOrganizationId()).isEqualTo(ORG_ID.toString());
    assertThat(capturedRequest.getAccountId()).isEqualTo(ACCOUNT_ID.toString());
    assertThat(access.role()).isEqualTo(UserRole.EVENT_MANAGER);
    assertThat(access.assignedEventIds()).containsExactly(EVENT_ID);
  }

  @Test
  void resolveAccessMapsPermissionDeniedUnauthenticatedAndForbiddenTrailerToForbidden() {
    failure = Status.PERMISSION_DENIED.withDescription("denied").asRuntimeException();
    assertThatThrownBy(() -> adapter.resolveAccess(ORG_ID, ACCOUNT_ID))
        .isInstanceOf(TicketException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.FORBIDDEN);

    failure = Status.UNAUTHENTICATED.withDescription("missing auth").asRuntimeException();
    assertThatThrownBy(() -> adapter.resolveAccess(ORG_ID, ACCOUNT_ID))
        .isInstanceOf(TicketException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.FORBIDDEN);

    Metadata trailers = new Metadata();
    trailers.put(ErrorMappingInterceptor.ERROR_CODE_KEY, ErrorCode.FORBIDDEN.name());
    failure = Status.PERMISSION_DENIED.withDescription("forbidden").asRuntimeException(trailers);
    assertThatThrownBy(() -> adapter.resolveAccess(ORG_ID, ACCOUNT_ID))
        .isInstanceOf(TicketException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.FORBIDDEN);
  }

  @Test
  void resolveAccessMapsUnavailableAndMalformedEventUuidToIdentityUnavailable() {
    failure = Status.UNAVAILABLE.withDescription("identity down").asRuntimeException();
    assertThatThrownBy(() -> adapter.resolveAccess(ORG_ID, ACCOUNT_ID))
        .isInstanceOf(TicketException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.TICKET_IDENTITY_UNAVAILABLE);

    failure = null;
    response =
        ResolveAccessResponse.newBuilder()
            .setRole("EVENT_MANAGER")
            .addAssignedEventIds("not-a-uuid")
            .build();
    assertThatThrownBy(() -> adapter.resolveAccess(ORG_ID, ACCOUNT_ID))
        .isInstanceOf(TicketException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.TICKET_IDENTITY_UNAVAILABLE);
  }

  @Test
  void constructorRejectsNonPositiveDeadline() {
    InMemoryUnaryChannel channel = new InMemoryUnaryChannel(this::dispatch);
    assertThatThrownBy(() -> new IdentityOrganizationAccessAdapter(channel, 0L))
        .isInstanceOf(IllegalArgumentException.class);
  }
}
