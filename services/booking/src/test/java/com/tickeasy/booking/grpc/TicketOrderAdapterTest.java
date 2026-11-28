package com.tickeasy.booking.grpc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.ticketing.PrepareOrderCancellationResponse;
import com.tickeasy.common.grpc.ticketing.RevertOrderCancellationResponse;
import com.tickeasy.common.grpc.ticketing.TicketOrderGrpc;
import io.grpc.Status;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class TicketOrderAdapterTest {

  private static final UUID ORDER_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID CANCELLATION_ID =
      UUID.fromString("22222222-2222-4222-8222-222222222222");

  private Status failWith;
  private TicketOrderAdapter adapter;

  @BeforeEach
  void setUp() {
    failWith = null;
    InMemoryUnaryChannel channel = new InMemoryUnaryChannel(this::dispatch);
    adapter = new TicketOrderAdapter(channel, 3000L);
  }

  private Object dispatch(String methodName, Object request) {
    if (failWith != null) {
      throw failWith.asRuntimeException();
    }
    if (methodName.equals(
        TicketOrderGrpc.getPrepareOrderCancellationMethod().getFullMethodName())) {
      return PrepareOrderCancellationResponse.newBuilder()
          .setAccepted(true)
          .setBlockedReason("")
          .setLockedTicketCount(2)
          .build();
    }
    if (methodName.equals(TicketOrderGrpc.getRevertOrderCancellationMethod().getFullMethodName())) {
      return RevertOrderCancellationResponse.newBuilder().setRevertedTicketCount(2).build();
    }
    throw Status.UNIMPLEMENTED.asRuntimeException();
  }

  @Test
  void prepareAndRevertDelegateOverChannel() {
    TicketOrderAdapter.PrepareCancellationResult prep =
        adapter.prepareOrderCancellation(ORDER_ID, CANCELLATION_ID);
    assertThat(prep.accepted()).isTrue();
    assertThat(prep.lockedTicketCount()).isEqualTo(2);

    int reverted = adapter.revertOrderCancellation(ORDER_ID, CANCELLATION_ID);
    assertThat(reverted).isEqualTo(2);
  }

  @Test
  void unavailableTicketingMapsToBookingTicketingUnavailable() {
    failWith = Status.UNAVAILABLE.withDescription("ticketing down");

    assertThatThrownBy(() -> adapter.prepareOrderCancellation(ORDER_ID, CANCELLATION_ID))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.BOOKING_TICKETING_UNAVAILABLE);
  }
}
