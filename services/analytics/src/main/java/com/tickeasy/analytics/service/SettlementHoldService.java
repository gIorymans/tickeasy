package com.tickeasy.analytics.service;

import java.util.UUID;

/**
 * Settlement holds requested by Catalog for organizer refund requests. A settlement is ON_HOLD
 * while any of its holds is ACTIVE; holds never outlive a successful payout.
 */
public interface SettlementHoldService {

  /**
   * Reports whether the event's settlement can still take an organizer refund request.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code
   *     ANALYTICS_SETTLEMENT_ORGANIZATION_MISMATCH} if the settlement belongs to another
   *     organization
   */
  RefundEligibility checkRefundEligibility(UUID organizationId, UUID eventId);

  /**
   * Holds the event's settlement for a refund request, revoking an unpaid approval if needed.
   * Repeating the call for the same request returns the existing hold.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code
   *     ANALYTICS_SETTLEMENT_ALREADY_PAID_OUT}, {@code ANALYTICS_SETTLEMENT_NOT_HOLDABLE}, {@code
   *     ANALYTICS_SETTLEMENT_HOLD_RELEASED} or {@code ANALYTICS_SETTLEMENT_ORGANIZATION_MISMATCH}
   */
  PlacedHold placeRefundHold(UUID organizationId, UUID eventId, UUID refundRequestId);

  /** Releases the hold of one refund request; returns released = false when none exists. */
  ReleasedHold releaseRefundHold(UUID refundRequestId);

  /**
   * @param settlementId null when the event has no settlement yet
   * @param settlementStatus null when the event has no settlement yet
   */
  record RefundEligibility(
      UUID settlementId, String settlementStatus, long paidAmount, boolean refundAllowed) {
    public boolean settlementExists() {
      return settlementId != null;
    }
  }

  /** All fields but {@code approvalRevoked} are null when the event has no settlement yet. */
  record PlacedHold(
      UUID settlementId, String settlementStatus, UUID holdId, boolean approvalRevoked) {
    public static PlacedHold noSettlement() {
      return new PlacedHold(null, null, null, false);
    }

    public boolean settlementExists() {
      return settlementId != null;
    }
  }

  /** Settlement fields are null when no hold exists for the request. */
  record ReleasedHold(boolean released, UUID settlementId, String settlementStatus) {}
}
