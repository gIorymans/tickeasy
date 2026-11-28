package com.tickeasy.catalog.model.dto.refund;

import com.tickeasy.common.enums.EventSessionStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Estimated effect of a 100% organizer refund (pricing-fee-business.md 6). Amounts are integers in
 * the smallest unit of {@code currency}. The platform fee of refunded tickets is waived; the
 * gateway fees of the payments and of the refunds become a debt of the organizer. Gateway fees are
 * estimated from the configured rates; the real debt uses the fees MoMo actually charged.
 */
public record RefundImpactResponse(
    UUID eventId,
    String currency,
    FeeRates feeRates,
    List<SessionImpact> sessions,
    Totals totals,
    Settlement settlement) {

  public record FeeRates(
      int gatewayPaymentFeeRateBp, int gatewayRefundFeeRateBp, String financeConfigVersion) {}

  /**
   * One session; {@code claimedByRefundRequestId} is the unfinished request already covering it,
   * which makes a new request including the session fail.
   */
  public record SessionImpact(
      String sessionId,
      Integer sessionNo,
      Instant startsAt,
      Instant endsAt,
      EventSessionStatus status,
      UUID claimedByRefundRequestId,
      long orderCount,
      long ticketCount,
      long paidAmount,
      long alreadyRefundedAmount,
      long refundAmount,
      long waivedPlatformFeeAmount,
      long estimatedGatewayPaymentFeeAmount,
      long estimatedGatewayRefundFeeAmount,
      long estimatedOrganizerDebtAmount) {}

  public record Totals(
      int sessionCount,
      long orderCount,
      long ticketCount,
      long paidAmount,
      long alreadyRefundedAmount,
      long refundAmount,
      long waivedPlatformFeeAmount,
      long estimatedGatewayPaymentFeeAmount,
      long estimatedGatewayRefundFeeAmount,
      long estimatedOrganizerDebtAmount) {}

  /** Whether Analytics still accepts a refund request for the event. */
  public record Settlement(
      boolean settlementExists,
      String settlementId,
      String settlementStatus,
      long paidAmount,
      boolean refundAllowed) {}
}
