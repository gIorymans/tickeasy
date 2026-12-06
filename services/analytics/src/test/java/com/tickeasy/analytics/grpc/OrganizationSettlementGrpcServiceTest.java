package com.tickeasy.analytics.grpc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.tickeasy.analytics.model.entity.OrganizerDebt;
import com.tickeasy.analytics.model.entity.Settlement;
import com.tickeasy.analytics.repository.OrganizerDebtRepository;
import com.tickeasy.analytics.repository.SettlementRepository;
import com.tickeasy.common.grpc.analytics.HasUnpaidDebtsRequest;
import com.tickeasy.common.grpc.analytics.HasUnpaidDebtsResponse;
import com.tickeasy.common.grpc.analytics.HasUnsettledPayoutsRequest;
import com.tickeasy.common.grpc.analytics.HasUnsettledPayoutsResponse;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import io.grpc.stub.StreamObserver;
import java.util.EnumSet;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class OrganizationSettlementGrpcServiceTest {

  private SettlementRepository settlementRepository;
  private OrganizerDebtRepository organizerDebtRepository;
  private OrganizationSettlementGrpcService grpcService;

  @BeforeEach
  void setUp() {
    settlementRepository = mock(SettlementRepository.class);
    organizerDebtRepository = mock(OrganizerDebtRepository.class);
    grpcService =
        new OrganizationSettlementGrpcService(settlementRepository, organizerDebtRepository);
  }

  @Test
  void hasUnsettledPayoutsReturnsRepositoryFlagForValidOrgId() {
    UUID orgId = UUID.randomUUID();
    when(settlementRepository.existsByOrgIdAndStatusIn(
            orgId,
            EnumSet.of(
                Settlement.Status.CALCULATED,
                Settlement.Status.ON_HOLD,
                Settlement.Status.APPROVED,
                Settlement.Status.PARTIALLY_PAID)))
        .thenReturn(true, false);

    RecordingObserver<HasUnsettledPayoutsResponse> trueObserver = new RecordingObserver<>();
    grpcService.hasUnsettledPayouts(
        HasUnsettledPayoutsRequest.newBuilder().setOrganizationId(orgId.toString()).build(),
        trueObserver);
    assertThat(trueObserver.error).isNull();
    assertThat(trueObserver.completed).isTrue();
    assertThat(trueObserver.value.getHasUnsettledPayouts()).isTrue();

    RecordingObserver<HasUnsettledPayoutsResponse> falseObserver = new RecordingObserver<>();
    grpcService.hasUnsettledPayouts(
        HasUnsettledPayoutsRequest.newBuilder().setOrganizationId(orgId.toString()).build(),
        falseObserver);
    assertThat(falseObserver.error).isNull();
    assertThat(falseObserver.completed).isTrue();
    assertThat(falseObserver.value.getHasUnsettledPayouts()).isFalse();
  }

  @Test
  void hasUnpaidDebtsReturnsRepositoryFlagForValidOrgId() {
    UUID orgId = UUID.randomUUID();
    when(organizerDebtRepository.existsByOrgIdAndStatus(orgId, OrganizerDebt.Status.UNPAID))
        .thenReturn(true, false);

    RecordingObserver<HasUnpaidDebtsResponse> trueObserver = new RecordingObserver<>();
    grpcService.hasUnpaidDebts(
        HasUnpaidDebtsRequest.newBuilder().setOrganizationId(orgId.toString()).build(),
        trueObserver);
    assertThat(trueObserver.error).isNull();
    assertThat(trueObserver.completed).isTrue();
    assertThat(trueObserver.value.getHasUnpaidDebts()).isTrue();

    RecordingObserver<HasUnpaidDebtsResponse> falseObserver = new RecordingObserver<>();
    grpcService.hasUnpaidDebts(
        HasUnpaidDebtsRequest.newBuilder().setOrganizationId(orgId.toString()).build(),
        falseObserver);
    assertThat(falseObserver.error).isNull();
    assertThat(falseObserver.completed).isTrue();
    assertThat(falseObserver.value.getHasUnpaidDebts()).isFalse();
  }

  @Test
  void rejectsMalformedOrgIdWithInvalidArgument() {
    RecordingObserver<HasUnsettledPayoutsResponse> payoutsObserver = new RecordingObserver<>();
    grpcService.hasUnsettledPayouts(
        HasUnsettledPayoutsRequest.newBuilder().setOrganizationId("bad-uuid").build(),
        payoutsObserver);
    assertThat(payoutsObserver.completed).isFalse();
    assertThat(((StatusRuntimeException) payoutsObserver.error).getStatus().getCode())
        .isEqualTo(Status.Code.INVALID_ARGUMENT);

    RecordingObserver<HasUnpaidDebtsResponse> debtsObserver = new RecordingObserver<>();
    grpcService.hasUnpaidDebts(
        HasUnpaidDebtsRequest.newBuilder().setOrganizationId("bad-uuid").build(), debtsObserver);
    assertThat(debtsObserver.completed).isFalse();
    assertThat(((StatusRuntimeException) debtsObserver.error).getStatus().getCode())
        .isEqualTo(Status.Code.INVALID_ARGUMENT);

    verifyNoInteractions(settlementRepository, organizerDebtRepository);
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
