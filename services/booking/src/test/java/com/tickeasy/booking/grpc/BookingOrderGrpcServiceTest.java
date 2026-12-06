package com.tickeasy.booking.grpc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.tickeasy.booking.model.entity.OrderCancellation;
import com.tickeasy.booking.model.entity.RefundBatch;
import com.tickeasy.booking.model.entity.RefundBatchItem;
import com.tickeasy.booking.repository.OrderCancellationRepository;
import com.tickeasy.booking.repository.OrderRepository;
import com.tickeasy.booking.repository.RefundBatchItemRepository;
import com.tickeasy.booking.repository.RefundBatchRepository;
import com.tickeasy.common.grpc.booking.CheckEventSettlementEligibilityRequest;
import com.tickeasy.common.grpc.booking.CheckEventSettlementEligibilityResponse;
import com.tickeasy.common.grpc.booking.HasPendingRefundsRequest;
import com.tickeasy.common.grpc.booking.HasPendingRefundsResponse;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import io.grpc.stub.StreamObserver;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class BookingOrderGrpcServiceTest {

  private static final UUID EVENT_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID BUYER_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final List<OrderCancellation.Status> PENDING_STATUSES =
      List.of(
          OrderCancellation.Status.PENDING,
          OrderCancellation.Status.PROCESSING,
          OrderCancellation.Status.FAILED);

  private OrderCancellationRepository cancellationRepository;
  private RefundBatchRepository refundBatchRepository;
  private RefundBatchItemRepository refundBatchItemRepository;
  private BookingOrderGrpcService service;

  @BeforeEach
  void setUp() {
    OrderRepository orderRepository = mock(OrderRepository.class);
    cancellationRepository = mock(OrderCancellationRepository.class);
    refundBatchRepository = mock(RefundBatchRepository.class);
    refundBatchItemRepository = mock(RefundBatchItemRepository.class);
    service =
        new BookingOrderGrpcService(
            orderRepository,
            cancellationRepository,
            refundBatchRepository,
            refundBatchItemRepository);
  }

  @Test
  void checkEventSettlementEligibilityReturnsEligibleOnlyWhenNoPendingWork() {
    when(cancellationRepository.countByEventIdAndStatusIn(EVENT_ID, PENDING_STATUSES))
        .thenReturn(0L);
    when(refundBatchRepository.countByEventIdAndStatusNot(EVENT_ID, RefundBatch.Status.COMPLETED))
        .thenReturn(0L);

    CapturingObserver<CheckEventSettlementEligibilityResponse> eligibleObs =
        new CapturingObserver<>();
    service.checkEventSettlementEligibility(
        CheckEventSettlementEligibilityRequest.newBuilder().setEventId(EVENT_ID.toString()).build(),
        eligibleObs);

    assertThat(eligibleObs.completed).isTrue();
    assertThat(eligibleObs.value.getEligible()).isTrue();
    assertThat(eligibleObs.value.getPendingCancellationCount()).isZero();
    assertThat(eligibleObs.value.getPendingRefundBatchCount()).isZero();

    when(cancellationRepository.countByEventIdAndStatusIn(EVENT_ID, PENDING_STATUSES))
        .thenReturn(2L);
    when(refundBatchRepository.countByEventIdAndStatusNot(EVENT_ID, RefundBatch.Status.COMPLETED))
        .thenReturn(1L);

    CapturingObserver<CheckEventSettlementEligibilityResponse> blockedObs =
        new CapturingObserver<>();
    service.checkEventSettlementEligibility(
        CheckEventSettlementEligibilityRequest.newBuilder().setEventId(EVENT_ID.toString()).build(),
        blockedObs);

    assertThat(blockedObs.value.getEligible()).isFalse();
    assertThat(blockedObs.value.getHasPendingCancellations()).isTrue();
    assertThat(blockedObs.value.getHasPendingRefundBatches()).isTrue();
    assertThat(blockedObs.value.getPendingCancellationCount()).isEqualTo(2);
    assertThat(blockedObs.value.getPendingRefundBatchCount()).isEqualTo(1);
  }

  @Test
  void checkEventSettlementEligibilityRejectsInvalidUuid() {
    CapturingObserver<CheckEventSettlementEligibilityResponse> observer = new CapturingObserver<>();
    service.checkEventSettlementEligibility(
        CheckEventSettlementEligibilityRequest.newBuilder().setEventId("not-a-uuid").build(),
        observer);

    assertThat(observer.error).isInstanceOf(StatusRuntimeException.class);
    assertThat(((StatusRuntimeException) observer.error).getStatus().getCode())
        .isEqualTo(Status.Code.INVALID_ARGUMENT);
  }

  @Test
  void hasPendingRefundsReturnsTrueForCancellationOrBatchItemAndFalseWhenClear() {
    when(cancellationRepository.existsByBuyerAccountIdAndStatusIn(BUYER_ID, PENDING_STATUSES))
        .thenReturn(false);
    when(refundBatchItemRepository.existsByBuyerAccountIdAndStatusNot(
            BUYER_ID, RefundBatchItem.Status.SUCCEEDED))
        .thenReturn(false);

    CapturingObserver<HasPendingRefundsResponse> clear = new CapturingObserver<>();
    service.hasPendingRefunds(
        HasPendingRefundsRequest.newBuilder().setBuyerAccountId(BUYER_ID.toString()).build(),
        clear);
    assertThat(clear.completed).isTrue();
    assertThat(clear.value.getHasPendingRefunds()).isFalse();

    when(cancellationRepository.existsByBuyerAccountIdAndStatusIn(BUYER_ID, PENDING_STATUSES))
        .thenReturn(true);
    CapturingObserver<HasPendingRefundsResponse> withCancellation = new CapturingObserver<>();
    service.hasPendingRefunds(
        HasPendingRefundsRequest.newBuilder().setBuyerAccountId(BUYER_ID.toString()).build(),
        withCancellation);
    assertThat(withCancellation.completed).isTrue();
    assertThat(withCancellation.value.getHasPendingRefunds()).isTrue();

    when(cancellationRepository.existsByBuyerAccountIdAndStatusIn(BUYER_ID, PENDING_STATUSES))
        .thenReturn(false);
    when(refundBatchItemRepository.existsByBuyerAccountIdAndStatusNot(
            BUYER_ID, RefundBatchItem.Status.SUCCEEDED))
        .thenReturn(true);
    CapturingObserver<HasPendingRefundsResponse> withBatchItem = new CapturingObserver<>();
    service.hasPendingRefunds(
        HasPendingRefundsRequest.newBuilder().setBuyerAccountId(BUYER_ID.toString()).build(),
        withBatchItem);
    assertThat(withBatchItem.completed).isTrue();
    assertThat(withBatchItem.value.getHasPendingRefunds()).isTrue();
  }

  @Test
  void hasPendingRefundsRejectsInvalidUuid() {
    CapturingObserver<HasPendingRefundsResponse> observer = new CapturingObserver<>();
    service.hasPendingRefunds(
        HasPendingRefundsRequest.newBuilder().setBuyerAccountId("not-a-uuid").build(), observer);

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
