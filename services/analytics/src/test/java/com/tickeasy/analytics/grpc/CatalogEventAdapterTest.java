package com.tickeasy.analytics.grpc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.catalog.CheckinEventSummary;
import com.tickeasy.common.grpc.catalog.ListCheckinEventsResponse;
import com.tickeasy.common.grpc.catalog.ListSessionsByEventResponse;
import com.tickeasy.common.grpc.catalog.LocalizedText;
import io.grpc.CallOptions;
import io.grpc.Channel;
import io.grpc.ClientCall;
import io.grpc.Metadata;
import io.grpc.MethodDescriptor;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.BiFunction;
import org.junit.jupiter.api.Test;

class CatalogEventAdapterTest {

  private static final UUID VALID_EVENT_ID =
      UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID VALID_EVENT_ID_2 =
      UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID VALID_ORG_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");

  @Test
  void listEventsByIdsSkipsMalformedEventIdAndDegradesMalformedOrgId() {
    Channel channel =
        new InMemoryUnaryChannel(
            (method, request) ->
                ListCheckinEventsResponse.newBuilder()
                    .addEvents(
                        CheckinEventSummary.newBuilder()
                            .setEventId(VALID_EVENT_ID.toString())
                            .setOrganizationId(VALID_ORG_ID.toString())
                            .setName(
                                LocalizedText.newBuilder()
                                    .setVi("Dem nhac 1")
                                    .setEn("Concert 1")
                                    .build())
                            .setSlug("concert-1")
                            .setStatus("PUBLISHED")
                            .build())
                    .addEvents(
                        CheckinEventSummary.newBuilder()
                            .setEventId("not-a-uuid")
                            .setOrganizationId(VALID_ORG_ID.toString())
                            .build())
                    .addEvents(
                        CheckinEventSummary.newBuilder()
                            .setEventId(VALID_EVENT_ID_2.toString())
                            .setOrganizationId("bad-org-uuid")
                            .setName(LocalizedText.newBuilder().setVi("Dem nhac 2").build())
                            .setSlug("concert-2")
                            .setStatus("PUBLISHED")
                            .build())
                    .build());

    CatalogEventAdapter adapter = new CatalogEventAdapter(channel, 3000L);
    Map<UUID, CatalogEventPort.CatalogEventSummary> result =
        adapter.listEventsByIds(List.of(VALID_EVENT_ID, VALID_EVENT_ID_2));

    assertThat(result).hasSize(2);
    assertThat(result.get(VALID_EVENT_ID).organizationId()).isEqualTo(VALID_ORG_ID);
    assertThat(result.get(VALID_EVENT_ID).nameVi()).isEqualTo("Dem nhac 1");
    assertThat(result.get(VALID_EVENT_ID_2).organizationId()).isNull();
    assertThat(result.get(VALID_EVENT_ID_2).nameVi()).isEqualTo("Dem nhac 2");
  }

  @Test
  void listEventsByIdsDegradesToEmptyMapWhenCatalogUnavailable() {
    Channel channel =
        new InMemoryUnaryChannel(
            (method, request) -> {
              throw Status.UNAVAILABLE.withDescription("down").asRuntimeException();
            });

    CatalogEventAdapter adapter = new CatalogEventAdapter(channel, 3000L);
    assertThat(adapter.listEventsByIds(List.of(VALID_EVENT_ID))).isEmpty();
  }

  @Test
  void getEventSessionsRejectsMalformedResponseUuid() {
    Channel channel =
        new InMemoryUnaryChannel(
            (method, request) ->
                ListSessionsByEventResponse.newBuilder().setEventId("bad-uuid").build());

    CatalogEventAdapter adapter = new CatalogEventAdapter(channel, 3000L);
    assertThatThrownBy(() -> adapter.getEventSessions(VALID_EVENT_ID))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_CATALOG_UNAVAILABLE);
  }

  private static final class InMemoryUnaryChannel extends Channel {
    private final BiFunction<String, Object, Object> handler;

    private InMemoryUnaryChannel(BiFunction<String, Object, Object> handler) {
      this.handler = handler;
    }

    @Override
    public <ReqT, RespT> ClientCall<ReqT, RespT> newCall(
        MethodDescriptor<ReqT, RespT> methodDescriptor, CallOptions callOptions) {
      return new InMemoryClientCall<>(methodDescriptor);
    }

    @Override
    public String authority() {
      return "in-memory";
    }

    private final class InMemoryClientCall<ReqT, RespT> extends ClientCall<ReqT, RespT> {
      private final MethodDescriptor<ReqT, RespT> methodDescriptor;
      private Listener<RespT> listener;
      private ReqT request;

      private InMemoryClientCall(MethodDescriptor<ReqT, RespT> methodDescriptor) {
        this.methodDescriptor = methodDescriptor;
      }

      @Override
      public void start(Listener<RespT> responseListener, Metadata headers) {
        this.listener = responseListener;
      }

      @Override
      public void request(int numMessages) {}

      @Override
      public void cancel(String message, Throwable cause) {}

      @Override
      public void halfClose() {
        try {
          @SuppressWarnings("unchecked")
          RespT response = (RespT) handler.apply(methodDescriptor.getFullMethodName(), request);
          listener.onHeaders(new Metadata());
          listener.onMessage(response);
          listener.onClose(Status.OK, new Metadata());
        } catch (StatusRuntimeException ex) {
          Metadata trailers = ex.getTrailers() != null ? ex.getTrailers() : new Metadata();
          listener.onClose(ex.getStatus(), trailers);
        }
      }

      @Override
      public void sendMessage(ReqT message) {
        this.request = message;
      }
    }
  }
}
