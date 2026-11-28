package com.tickeasy.ticketing.grpc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.tickeasy.common.grpc.ticketing.PrepareOrderCancellationRequest;
import com.tickeasy.common.grpc.ticketing.PrepareOrderCancellationResponse;
import com.tickeasy.common.grpc.ticketing.RevertOrderCancellationRequest;
import com.tickeasy.common.grpc.ticketing.RevertOrderCancellationResponse;
import com.tickeasy.ticketing.repository.TicketRepository;
import com.tickeasy.ticketing.service.TicketCancellationService;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import io.grpc.stub.StreamObserver;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class TicketOrderGrpcServiceTest {

  private static final UUID ORDER_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID CANCELLATION_ID =
      UUID.fromString("22222222-2222-4222-8222-222222222222");

  private TicketCancellationService ticketCancellationService;
  private TicketOrderGrpcService grpcService;

  @BeforeEach
  void setUp() {
    TicketRepository ticketRepository = mock(TicketRepository.class);
    ticketCancellationService = mock(TicketCancellationService.class);
    grpcService = new TicketOrderGrpcService(ticketRepository, ticketCancellationService);
  }

  @Test
  void prepareAndRevertOrderCancellationDelegateAndReturnCounts() {
    when(ticketCancellationService.prepareOrderCancellation(ORDER_ID, CANCELLATION_ID))
        .thenReturn(new TicketCancellationService.PrepareCancellationResult(true, "", 3));
    when(ticketCancellationService.revertOrderCancellation(ORDER_ID, CANCELLATION_ID))
        .thenReturn(3);

    CapturingObserver<PrepareOrderCancellationResponse> prepObserver = new CapturingObserver<>();
    grpcService.prepareOrderCancellation(
        PrepareOrderCancellationRequest.newBuilder()
            .setOrderId(ORDER_ID.toString())
            .setCancellationId(CANCELLATION_ID.toString())
            .build(),
        prepObserver);

    assertThat(prepObserver.completed).isTrue();
    assertThat(prepObserver.value.getAccepted()).isTrue();
    assertThat(prepObserver.value.getLockedTicketCount()).isEqualTo(3);

    CapturingObserver<RevertOrderCancellationResponse> revertObserver = new CapturingObserver<>();
    grpcService.revertOrderCancellation(
        RevertOrderCancellationRequest.newBuilder()
            .setOrderId(ORDER_ID.toString())
            .setCancellationId(CANCELLATION_ID.toString())
            .build(),
        revertObserver);

    assertThat(revertObserver.completed).isTrue();
    assertThat(revertObserver.value.getRevertedTicketCount()).isEqualTo(3);
  }

  @Test
  void prepareOrderCancellationRejectsInvalidUuid() {
    CapturingObserver<PrepareOrderCancellationResponse> observer = new CapturingObserver<>();
    grpcService.prepareOrderCancellation(
        PrepareOrderCancellationRequest.newBuilder()
            .setOrderId("bad-uuid")
            .setCancellationId(CANCELLATION_ID.toString())
            .build(),
        observer);

    assertThat(observer.error).isInstanceOf(StatusRuntimeException.class);
    assertThat(((StatusRuntimeException) observer.error).getStatus().getCode())
        .isEqualTo(Status.Code.INVALID_ARGUMENT);
  }

  private static final class CapturingObserver<T> implements StreamObserver<T> {
    private T value;
    private Throwable error;
    private boolean completed;

    @Override
    public void onNext(T value) {
      this.value = value;
    }

    @Override
    public void onError(Throwable t) {
      this.error = t;
    }

    @Override
    public void onCompleted() {
      this.completed = true;
    }
  }
}
