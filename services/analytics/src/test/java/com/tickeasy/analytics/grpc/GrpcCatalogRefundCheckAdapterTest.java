package com.tickeasy.analytics.grpc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.ErrorMappingInterceptor;
import com.tickeasy.common.grpc.catalog.CheckEventPendingRefundsRequest;
import com.tickeasy.common.grpc.catalog.CheckEventPendingRefundsResponse;
import io.grpc.CallOptions;
import io.grpc.Channel;
import io.grpc.ClientCall;
import io.grpc.Metadata;
import io.grpc.MethodDescriptor;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import java.util.UUID;
import java.util.function.BiFunction;
import org.junit.jupiter.api.Test;

class GrpcCatalogRefundCheckAdapterTest {

  private static final UUID EVENT_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");

  @Test
  void checkPendingRefundRequestsMapsPendingAndCleanResponses() {
    Channel pendingChannel =
        new InMemoryUnaryChannel(
            (method, request) -> {
              assertThat(((CheckEventPendingRefundsRequest) request).getEventId())
                  .isEqualTo(EVENT_ID.toString());
              return CheckEventPendingRefundsResponse.newBuilder()
                  .setHasPendingRefundRequests(true)
                  .setPendingCount(2)
                  .build();
            });

    GrpcCatalogRefundCheckAdapter pendingAdapter =
        new GrpcCatalogRefundCheckAdapter(pendingChannel, 3000L);
    CatalogRefundCheckPort.PendingRefundStatus pendingStatus =
        pendingAdapter.checkPendingRefundRequests(EVENT_ID);
    assertThat(pendingStatus.hasPendingRefundRequests()).isTrue();
    assertThat(pendingStatus.pendingCount()).isEqualTo(2);

    Channel cleanChannel =
        new InMemoryUnaryChannel(
            (method, request) -> {
              assertThat(((CheckEventPendingRefundsRequest) request).getEventId())
                  .isEqualTo(EVENT_ID.toString());
              return CheckEventPendingRefundsResponse.newBuilder()
                  .setHasPendingRefundRequests(false)
                  .setPendingCount(0)
                  .build();
            });

    GrpcCatalogRefundCheckAdapter cleanAdapter =
        new GrpcCatalogRefundCheckAdapter(cleanChannel, 3000L);
    CatalogRefundCheckPort.PendingRefundStatus cleanStatus =
        cleanAdapter.checkPendingRefundRequests(EVENT_ID);
    assertThat(cleanStatus.hasPendingRefundRequests()).isFalse();
    assertThat(cleanStatus.pendingCount()).isZero();
  }

  @Test
  void checkPendingRefundRequestsMapsInvalidArgumentAndUnavailableErrors() {
    Channel invalidChannel =
        new InMemoryUnaryChannel(
            (method, request) -> {
              throw Status.INVALID_ARGUMENT.withDescription("bad eventId").asRuntimeException();
            });
    GrpcCatalogRefundCheckAdapter invalidAdapter =
        new GrpcCatalogRefundCheckAdapter(invalidChannel, 3000L);
    assertThatThrownBy(() -> invalidAdapter.checkPendingRefundRequests(EVENT_ID))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_EVENT_ID_INVALID);

    Channel trailerInvalidChannel =
        new InMemoryUnaryChannel(
            (method, request) -> {
              Metadata trailers = new Metadata();
              trailers.put(
                  ErrorMappingInterceptor.ERROR_CODE_KEY,
                  ErrorCode.CATALOG_EVENT_ID_INVALID.name());
              throw Status.INVALID_ARGUMENT
                  .withDescription("bad eventId")
                  .asRuntimeException(trailers);
            });
    GrpcCatalogRefundCheckAdapter trailerInvalidAdapter =
        new GrpcCatalogRefundCheckAdapter(trailerInvalidChannel, 3000L);
    assertThatThrownBy(() -> trailerInvalidAdapter.checkPendingRefundRequests(EVENT_ID))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_EVENT_ID_INVALID);

    Channel trailerNotFoundChannel =
        new InMemoryUnaryChannel(
            (method, request) -> {
              Metadata trailers = new Metadata();
              trailers.put(
                  ErrorMappingInterceptor.ERROR_CODE_KEY, ErrorCode.CATALOG_EVENT_NOT_FOUND.name());
              throw Status.NOT_FOUND.withDescription("missing event").asRuntimeException(trailers);
            });
    GrpcCatalogRefundCheckAdapter trailerNotFoundAdapter =
        new GrpcCatalogRefundCheckAdapter(trailerNotFoundChannel, 3000L);
    assertThatThrownBy(() -> trailerNotFoundAdapter.checkPendingRefundRequests(EVENT_ID))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_CATALOG_UNAVAILABLE);

    Channel unavailableChannel =
        new InMemoryUnaryChannel(
            (method, request) -> {
              throw Status.UNAVAILABLE.withDescription("catalog down").asRuntimeException();
            });
    GrpcCatalogRefundCheckAdapter unavailableAdapter =
        new GrpcCatalogRefundCheckAdapter(unavailableChannel, 3000L);
    assertThatThrownBy(() -> unavailableAdapter.checkPendingRefundRequests(EVENT_ID))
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
