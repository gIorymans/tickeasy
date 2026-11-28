package com.tickeasy.booking.service.support;

import com.tickeasy.booking.model.value.RefundPolicySnapshot;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;

public final class RefundPolicyEvaluator {

  public static final String POLICY_TYPE_TIERED = "TIERED";
  public static final String BLOCKED_NON_REFUNDABLE = "NON_REFUNDABLE";
  public static final String BLOCKED_PAST_LAST_TIER = "PAST_LAST_TIER";

  private static final long BASIS_POINTS = 10_000L;

  public record NextTier(Instant startsAt, int refundRateBp) {}

  public record Evaluation(
      boolean cancellable,
      String blockedReason,
      int refundRateBp,
      long refundAmount,
      long retainedAmount,
      Integer appliedMinHoursBeforeSession,
      NextTier nextTier) {}

  private RefundPolicyEvaluator() {}

  public static Evaluation evaluate(
      RefundPolicySnapshot policy, long payableAmount, Instant sessionStartAt, Instant now) {
    long safePayable = Math.max(0L, payableAmount);
    if (policy == null || !POLICY_TYPE_TIERED.equalsIgnoreCase(policy.getType())) {
      return new Evaluation(false, BLOCKED_NON_REFUNDABLE, 0, 0L, safePayable, null, null);
    }
    if (sessionStartAt == null || now == null || !now.isBefore(sessionStartAt)) {
      return new Evaluation(false, BLOCKED_PAST_LAST_TIER, 0, 0L, safePayable, null, null);
    }

    List<RefundPolicySnapshot.Tier> tiers =
        policy.getTiers() == null
            ? List.of()
            : policy.getTiers().stream()
                .filter(Objects::nonNull)
                .filter(t -> t.getMinHoursBeforeSession() != null && t.getRefundRateBp() != null)
                .sorted(
                    Comparator.comparingInt(RefundPolicySnapshot.Tier::getMinHoursBeforeSession)
                        .reversed())
                .toList();

    Duration remaining = Duration.between(now, sessionStartAt);
    int matchedIndex = -1;
    for (int i = 0; i < tiers.size(); i++) {
      int minHours = tiers.get(i).getMinHoursBeforeSession();
      if (minHours >= 0 && remaining.compareTo(Duration.ofHours(minHours)) >= 0) {
        matchedIndex = i;
        break;
      }
    }

    if (matchedIndex < 0) {
      return new Evaluation(true, null, 0, 0L, safePayable, null, null);
    }

    RefundPolicySnapshot.Tier matched = tiers.get(matchedIndex);
    int rateBp = Math.max(0, Math.min((int) BASIS_POINTS, matched.getRefundRateBp()));
    long refundAmount = roundHalfUp(safePayable, rateBp);
    long retainedAmount = safePayable - refundAmount;

    int minHours = matched.getMinHoursBeforeSession();
    NextTier nextTier = null;
    if (matchedIndex + 1 < tiers.size()) {
      RefundPolicySnapshot.Tier next = tiers.get(matchedIndex + 1);
      int nextRateBp = Math.max(0, Math.min((int) BASIS_POINTS, next.getRefundRateBp()));
      nextTier = new NextTier(sessionStartAt.minus(Duration.ofHours(minHours)), nextRateBp);
    } else if (minHours > 0) {
      nextTier = new NextTier(sessionStartAt.minus(Duration.ofHours(minHours)), 0);
    }

    return new Evaluation(true, null, rateBp, refundAmount, retainedAmount, minHours, nextTier);
  }

  public static long roundHalfUp(long payableAmount, int refundRateBp) {
    if (payableAmount <= 0L || refundRateBp <= 0) {
      return 0L;
    }
    return (Math.multiplyExact(payableAmount, refundRateBp) + BASIS_POINTS / 2L) / BASIS_POINTS;
  }
}
