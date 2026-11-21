package com.tickeasy.analytics.service.impl;

import com.tickeasy.analytics.model.entity.Settlement;
import com.tickeasy.analytics.model.entity.SettlementApprovalRevocation;
import com.tickeasy.analytics.model.entity.SettlementHold;
import com.tickeasy.analytics.repository.SettlementApprovalRevocationRepository;
import com.tickeasy.analytics.repository.SettlementHoldRepository;
import com.tickeasy.analytics.repository.SettlementPayoutRepository;
import com.tickeasy.analytics.repository.SettlementRepository;
import com.tickeasy.analytics.service.SettlementHoldService;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class SettlementHoldServiceImpl implements SettlementHoldService {
  static final String REFUND_REQUEST_REVOKE_REASON = "ORGANIZER_REFUND_REQUESTED";

  private final SettlementRepository settlements;
  private final SettlementHoldRepository holds;
  private final SettlementPayoutRepository payouts;
  private final SettlementApprovalRevocationRepository revocations;

  @Override
  @Transactional(readOnly = true)
  public RefundEligibility checkRefundEligibility(UUID organizationId, UUID eventId) {
    Optional<Settlement> found = settlements.findByEventId(eventId);
    if (found.isEmpty()) {
      return new RefundEligibility(null, null, 0, true);
    }
    Settlement settlement = found.get();
    requireOrganization(settlement, organizationId);
    long paidAmount = payouts.sumAmountBySettlementId(settlement.getId());
    boolean allowed = paidAmount == 0 && isHoldable(settlement.getStatus());
    return new RefundEligibility(
        settlement.getId(), settlement.getStatus().name(), paidAmount, allowed);
  }

  @Override
  @Transactional
  public PlacedHold placeRefundHold(UUID organizationId, UUID eventId, UUID refundRequestId) {
    // The settlement lock serializes holds, payouts and approvals of the same event.
    Optional<Settlement> found = settlements.findByEventIdForUpdate(eventId);
    if (found.isEmpty()) {
      return PlacedHold.noSettlement();
    }
    Settlement settlement = found.get();
    requireOrganization(settlement, organizationId);

    Optional<SettlementHold> existing =
        holds.findByReasonTypeAndReferenceId(
            SettlementHold.ReasonType.REFUND_REQUEST, refundRequestId);
    if (existing.isPresent()) {
      return replay(existing.get(), settlement);
    }

    if (payouts.sumAmountBySettlementId(settlement.getId()) > 0) {
      throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_ALREADY_PAID_OUT);
    }
    boolean approvalRevoked = false;
    switch (settlement.getStatus()) {
      case CALCULATED, ON_HOLD -> {}
      case APPROVED -> {
        revokeApproval(settlement, refundRequestId);
        approvalRevoked = true;
      }
      case PARTIALLY_PAID, PAID ->
          throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_ALREADY_PAID_OUT);
      default -> throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_NOT_HOLDABLE);
    }

    SettlementHold hold =
        holds.save(
            SettlementHold.builder()
                .settlementId(settlement.getId())
                .reasonType(SettlementHold.ReasonType.REFUND_REQUEST)
                .referenceId(refundRequestId)
                .status(SettlementHold.Status.ACTIVE)
                .build());
    settlement.setStatus(Settlement.Status.ON_HOLD);
    return new PlacedHold(
        settlement.getId(), settlement.getStatus().name(), hold.getId(), approvalRevoked);
  }

  @Override
  @Transactional
  public ReleasedHold releaseRefundHold(UUID refundRequestId) {
    Optional<SettlementHold> found =
        holds.findByReasonTypeAndReferenceId(
            SettlementHold.ReasonType.REFUND_REQUEST, refundRequestId);
    if (found.isEmpty()) {
      return new ReleasedHold(false, null, null);
    }
    SettlementHold hold = found.get();
    Settlement settlement =
        settlements
            .findByIdForUpdate(hold.getSettlementId())
            .orElseThrow(() -> new IllegalStateException("Hold references a missing settlement"));

    if (hold.getStatus() == SettlementHold.Status.ACTIVE) {
      hold.setStatus(SettlementHold.Status.RELEASED);
      hold.setReleasedAt(Instant.now());
      holds.saveAndFlush(hold);
    }
    // Reading after the lock sees holds released by transactions that committed before it.
    if (settlement.getStatus() == Settlement.Status.ON_HOLD
        && !holds.existsBySettlementIdAndStatus(settlement.getId(), SettlementHold.Status.ACTIVE)) {
      settlement.setStatus(Settlement.Status.CALCULATED);
    }
    return new ReleasedHold(true, settlement.getId(), settlement.getStatus().name());
  }

  private PlacedHold replay(SettlementHold hold, Settlement settlement) {
    if (!hold.getSettlementId().equals(settlement.getId())) {
      throw new BusinessException(
          ErrorCode.ANALYTICS_SETTLEMENT_NOT_HOLDABLE,
          "The refund request already holds another settlement");
    }
    if (hold.getStatus() == SettlementHold.Status.RELEASED) {
      throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_HOLD_RELEASED);
    }
    return new PlacedHold(settlement.getId(), settlement.getStatus().name(), hold.getId(), false);
  }

  // The withdrawn approval stays as audit only; admins must approve the recalculated figures.
  private void revokeApproval(Settlement settlement, UUID refundRequestId) {
    revocations.save(
        SettlementApprovalRevocation.builder()
            .settlementId(settlement.getId())
            .approvedBy(settlement.getApprovedBy())
            .approvedAt(settlement.getFinalizedAt())
            .revokedAt(Instant.now())
            .revokeReason(REFUND_REQUEST_REVOKE_REASON)
            .refundRequestId(refundRequestId)
            .build());
    settlement.setApprovedBy(null);
    settlement.setFinalizedAt(null);
    settlement.setStatus(Settlement.Status.CALCULATED);
  }

  private boolean isHoldable(Settlement.Status status) {
    return status == Settlement.Status.CALCULATED
        || status == Settlement.Status.ON_HOLD
        || status == Settlement.Status.APPROVED;
  }

  private void requireOrganization(Settlement settlement, UUID organizationId) {
    if (!settlement.getOrgId().equals(organizationId)) {
      throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_ORGANIZATION_MISMATCH);
    }
  }
}
