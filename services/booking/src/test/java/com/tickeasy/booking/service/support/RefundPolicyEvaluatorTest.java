package com.tickeasy.booking.service.support;

import static org.assertj.core.api.Assertions.assertThat;

import com.tickeasy.booking.model.value.RefundPolicySnapshot;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;

class RefundPolicyEvaluatorTest {

  private static final Instant SESSION_START = Instant.parse("2026-12-10T12:00:00Z");

  @Test
  void evaluatesExactBoundaryTiersAndNextTierCorrectly() {
    RefundPolicySnapshot policy =
        RefundPolicySnapshot.builder()
            .type("TIERED")
            .tiers(
                List.of(
                    new RefundPolicySnapshot.Tier(24, 5000),
                    new RefundPolicySnapshot.Tier(72, 8000)))
            .build();

    Instant at72Hours = SESSION_START.minusSeconds(72L * 3600L);
    RefundPolicyEvaluator.Evaluation eval72 =
        RefundPolicyEvaluator.evaluate(policy, 1_000_000L, SESSION_START, at72Hours);
    assertThat(eval72.cancellable()).isTrue();
    assertThat(eval72.blockedReason()).isNull();
    assertThat(eval72.refundRateBp()).isEqualTo(8000);
    assertThat(eval72.refundAmount()).isEqualTo(800_000L);
    assertThat(eval72.retainedAmount()).isEqualTo(200_000L);
    assertThat(eval72.appliedMinHoursBeforeSession()).isEqualTo(72);
    assertThat(eval72.nextTier()).isNotNull();
    assertThat(eval72.nextTier().startsAt()).isEqualTo(at72Hours);
    assertThat(eval72.nextTier().refundRateBp()).isEqualTo(5000);

    Instant oneSecondBelow72h = at72Hours.plusSeconds(1);
    RefundPolicyEvaluator.Evaluation evalBelow72 =
        RefundPolicyEvaluator.evaluate(policy, 1_000_000L, SESSION_START, oneSecondBelow72h);
    assertThat(evalBelow72.cancellable()).isTrue();
    assertThat(evalBelow72.refundRateBp()).isEqualTo(5000);
    assertThat(evalBelow72.appliedMinHoursBeforeSession()).isEqualTo(24);
    assertThat(evalBelow72.nextTier()).isNotNull();
    assertThat(evalBelow72.nextTier().startsAt())
        .isEqualTo(SESSION_START.minusSeconds(24L * 3600L));
    assertThat(evalBelow72.nextTier().refundRateBp()).isZero();
  }

  @Test
  void allowsZeroPercentCancellationAfterLastTierBeforeSessionStart() {
    RefundPolicySnapshot policy =
        RefundPolicySnapshot.builder()
            .type("TIERED")
            .tiers(List.of(new RefundPolicySnapshot.Tier(24, 5000)))
            .build();

    Instant twelveHoursBefore = SESSION_START.minusSeconds(12L * 3600L);
    RefundPolicyEvaluator.Evaluation eval =
        RefundPolicyEvaluator.evaluate(policy, 1_000_000L, SESSION_START, twelveHoursBefore);

    assertThat(eval.cancellable()).isTrue();
    assertThat(eval.blockedReason()).isNull();
    assertThat(eval.refundRateBp()).isZero();
    assertThat(eval.refundAmount()).isZero();
    assertThat(eval.retainedAmount()).isEqualTo(1_000_000L);
    assertThat(eval.appliedMinHoursBeforeSession()).isNull();
    assertThat(eval.nextTier()).isNull();
  }

  @Test
  void rejectsAtOrAfterSessionStartAndNonRefundablePolicy() {
    RefundPolicySnapshot tiered =
        RefundPolicySnapshot.builder()
            .type("TIERED")
            .tiers(List.of(new RefundPolicySnapshot.Tier(24, 5000)))
            .build();

    RefundPolicyEvaluator.Evaluation atStart =
        RefundPolicyEvaluator.evaluate(tiered, 1_000_000L, SESSION_START, SESSION_START);
    assertThat(atStart.cancellable()).isFalse();
    assertThat(atStart.blockedReason()).isEqualTo(RefundPolicyEvaluator.BLOCKED_PAST_LAST_TIER);

    RefundPolicyEvaluator.Evaluation afterStart =
        RefundPolicyEvaluator.evaluate(
            tiered, 1_000_000L, SESSION_START, SESSION_START.plusSeconds(60));
    assertThat(afterStart.cancellable()).isFalse();
    assertThat(afterStart.blockedReason()).isEqualTo(RefundPolicyEvaluator.BLOCKED_PAST_LAST_TIER);

    RefundPolicySnapshot nonRefundable =
        RefundPolicySnapshot.builder().type("NON_REFUNDABLE").tiers(List.of()).build();
    RefundPolicyEvaluator.Evaluation nonRefEval =
        RefundPolicyEvaluator.evaluate(
            nonRefundable, 1_000_000L, SESSION_START, SESSION_START.minusSeconds(100_000L));
    assertThat(nonRefEval.cancellable()).isFalse();
    assertThat(nonRefEval.blockedReason()).isEqualTo(RefundPolicyEvaluator.BLOCKED_NON_REFUNDABLE);
  }

  @Test
  void roundsHalfUpToWholeVnd() {
    assertThat(RefundPolicyEvaluator.roundHalfUp(101L, 5000)).isEqualTo(51L);
    assertThat(RefundPolicyEvaluator.roundHalfUp(101L, 4900)).isEqualTo(49L);
    assertThat(RefundPolicyEvaluator.roundHalfUp(333_333L, 7000)).isEqualTo(233_333L);
    assertThat(RefundPolicyEvaluator.roundHalfUp(1L, 5000)).isEqualTo(1L);
  }
}
