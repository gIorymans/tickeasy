package com.tickeasy.analytics.grpc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.booking.CheckEventSettlementEligibilityResponse;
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

class BookingSettlementEligibilityAdapterTest {

  private static final UUID EVENT_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");

  @Test
  void checkEventSettlementEligibilityMapsGrpcResponse() {
    Channel channel =
        new InMemoryUnaryChannel(
            (method, request) ->
                CheckEventSettlementEligibilityResponse.newBuilder()
                    .setEligible(false)
                    .setHasPendingCancellations(true)
                    .setHasPendingRefundBatches(false)
                    .setPendingCancellationCount(2)
                    .setPendingRefundBatchCount(0)
                    .build());

    BookingSettlementEligibilityAdapter adapter =
        new BookingSettlementEligibilityAdapter(channel, 3000L);
    BookingSettlementEligibilityPort.EligibilityResult result =
        adapter.checkEventSettlementEligibility(EVENT_ID);

    assertThat(result.eligible()).isFalse();
    assertThat(result.hasPendingCancellations()).isTrue();
    assertThat(result.pendingCancellationCount()).isEqualTo(2);
  }

  @Test
  void checkEventSettlementEligibilityMapsInvalidArgumentAndUnavailableErrors() {
    Channel invalidChannel =
        new InMemoryUnaryChannel(
            (method, request) -> {
              throw Status.INVALID_ARGUMENT.withDescription("bad eventId").asRuntimeException();
            });
    BookingSettlementEligibilityAdapter invalidAdapter =
        new BookingSettlementEligibilityAdapter(invalidChannel, 3000L);
    assertThatThrownBy(() -> invalidAdapter.checkEventSettlementEligibility(EVENT_ID))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_EVENT_ID_INVALID);

    Channel unavailableChannel =
        new InMemoryUnaryChannel(
            (method, request) -> {
              throw Status.UNAVAILABLE.withDescription("booking down").asRuntimeException();
            });
    BookingSettlementEligibilityAdapter unavailableAdapter =
        new BookingSettlementEligibilityAdapter(unavailableChannel, 3000L);
    assertThatThrownBy(() -> unavailableAdapter.checkEventSettlementEligibility(EVENT_ID))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_BOOKING_UNAVAILABLE);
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
