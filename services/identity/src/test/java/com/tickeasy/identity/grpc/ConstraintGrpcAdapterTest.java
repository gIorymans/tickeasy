package com.tickeasy.identity.grpc;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ConstraintGrpcAdapterTest {

  private final AccountConstraintGrpcAdapter accountAdapter = new AccountConstraintGrpcAdapter();
  private final OrganizationConstraintGrpcAdapter orgAdapter =
      new OrganizationConstraintGrpcAdapter();
  private final UUID sampleId = UUID.randomUUID();

  @Test
  void accountAdapterFailsClosedWithUnavailableStatus() {
    assertThatThrownBy(() -> accountAdapter.hasUpcomingValidTickets(sampleId))
        .isInstanceOf(StatusRuntimeException.class)
        .satisfies(
            ex -> {
              StatusRuntimeException sre = (StatusRuntimeException) ex;
              org.assertj.core.api.Assertions.assertThat(sre.getStatus().getCode())
                  .isEqualTo(Status.Code.UNAVAILABLE);
            });

    assertThatThrownBy(() -> accountAdapter.hasPendingRefunds(sampleId))
        .isInstanceOf(StatusRuntimeException.class)
        .satisfies(
            ex -> {
              StatusRuntimeException sre = (StatusRuntimeException) ex;
              org.assertj.core.api.Assertions.assertThat(sre.getStatus().getCode())
                  .isEqualTo(Status.Code.UNAVAILABLE);
            });
  }

  @Test
  void orgAdapterFailsClosedWithUnavailableStatus() {
    assertThatThrownBy(() -> orgAdapter.hasUnfinishedEvents(sampleId))
        .isInstanceOf(StatusRuntimeException.class)
        .satisfies(
            ex -> {
              StatusRuntimeException sre = (StatusRuntimeException) ex;
              org.assertj.core.api.Assertions.assertThat(sre.getStatus().getCode())
                  .isEqualTo(Status.Code.UNAVAILABLE);
            });

    assertThatThrownBy(() -> orgAdapter.hasUnsettledPayouts(sampleId))
        .isInstanceOf(StatusRuntimeException.class)
        .satisfies(
            ex -> {
              StatusRuntimeException sre = (StatusRuntimeException) ex;
              org.assertj.core.api.Assertions.assertThat(sre.getStatus().getCode())
                  .isEqualTo(Status.Code.UNAVAILABLE);
            });

    assertThatThrownBy(() -> orgAdapter.hasUnpaidDebts(sampleId))
        .isInstanceOf(StatusRuntimeException.class)
        .satisfies(
            ex -> {
              StatusRuntimeException sre = (StatusRuntimeException) ex;
              org.assertj.core.api.Assertions.assertThat(sre.getStatus().getCode())
                  .isEqualTo(Status.Code.UNAVAILABLE);
            });
  }
}
