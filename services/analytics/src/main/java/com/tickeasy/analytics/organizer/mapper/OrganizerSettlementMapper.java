package com.tickeasy.analytics.organizer.mapper;

import com.tickeasy.analytics.model.entity.Settlement;
import com.tickeasy.analytics.model.entity.SettlementHold;
import com.tickeasy.analytics.model.entity.SettlementLine;
import com.tickeasy.analytics.model.entity.SettlementPayout;
import com.tickeasy.analytics.organizer.dto.debt.DebtSummaryResponse;
import com.tickeasy.analytics.organizer.dto.settlement.SettlementDetailResponse;
import com.tickeasy.analytics.organizer.dto.settlement.SettlementHoldResponse;
import com.tickeasy.analytics.organizer.dto.settlement.SettlementPayoutResponse;
import com.tickeasy.analytics.organizer.dto.settlement.SettlementStatementResponse;
import com.tickeasy.analytics.organizer.dto.settlement.SettlementSummaryResponse;
import com.tickeasy.analytics.organizer.dto.settlement.StatementLineResponse;
import com.tickeasy.analytics.organizer.dto.settlement.StatementTotalsResponse;
import java.util.List;
import org.springframework.stereotype.Component;

/** Maps settlement entities to the organizer's API responses. */
@Component
public class OrganizerSettlementMapper {
  static final String DEFAULT_CURRENCY = "VND";

  public SettlementSummaryResponse toSummary(Settlement settlement, long paidAmount) {
    return new SettlementSummaryResponse(
        settlement.getId(),
        settlement.getEventId(),
        settlement.getStatus().name(),
        currencyOf(settlement.getCurrency()),
        settlement.getGrossAmount(),
        settlement.getOrgNetAmount(),
        settlement.getDebtAmount(),
        paidAmount,
        settlement.getCalculatedAt(),
        settlement.getFinalizedAt(),
        settlement.getPayoutDueAt(),
        settlement.getLastSessionEndsAt(),
        settlement.getCreatedAt());
  }

  public SettlementDetailResponse toDetail(
      Settlement settlement,
      long paidAmount,
      List<SettlementHold> activeHolds,
      List<SettlementPayout> payouts,
      DebtSummaryResponse debt) {
    return new SettlementDetailResponse(
        settlement.getId(),
        settlement.getEventId(),
        settlement.getStatus().name(),
        currencyOf(settlement.getCurrency()),
        settlement.getGrossAmount(),
        settlement.getDiscountAmount(),
        settlement.getOrganizerDiscountAmount(),
        settlement.getPlatformDiscountAmount(),
        settlement.getPlatformSubsidyAmount(),
        settlement.getPlatformFeeAmount(),
        settlement.getGatewayFeeAmount(),
        settlement.getRefundedAmount(),
        settlement.getOrganizerReceivableAmount(),
        settlement.getOrganizerLiabilityAmount(),
        settlement.getOrgNetAmount(),
        settlement.getDebtAmount(),
        paidAmount,
        remainingPayout(settlement, paidAmount),
        settlement.getCalculatedAt(),
        settlement.getFinalizedAt(),
        settlement.getPayoutDueAt(),
        settlement.getLastSessionEndsAt(),
        settlement.getCreatedAt(),
        activeHolds.stream().map(this::toHold).toList(),
        payouts.stream().map(this::toPayout).toList(),
        debt);
  }

  public SettlementStatementResponse toStatement(
      Settlement settlement,
      long paidAmount,
      List<SettlementLine> orderedLines,
      List<SettlementPayout> payouts,
      DebtSummaryResponse debt) {
    StatementTotalsResponse totals =
        new StatementTotalsResponse(
            settlement.getGrossAmount(),
            settlement.getOrganizerReceivableAmount(),
            settlement.getOrganizerLiabilityAmount(),
            settlement.getOrganizerReceivableAmount() - settlement.getOrganizerLiabilityAmount(),
            settlement.getOrgNetAmount(),
            settlement.getDebtAmount(),
            paidAmount,
            remainingPayout(settlement, paidAmount));
    return new SettlementStatementResponse(
        settlement.getId(),
        settlement.getEventId(),
        settlement.getStatus().name(),
        currencyOf(settlement.getCurrency()),
        settlement.getCalculatedAt(),
        settlement.getFinalizedAt(),
        settlement.getPayoutDueAt(),
        settlement.getLastSessionEndsAt(),
        orderedLines.stream().map(this::toLine).toList(),
        totals,
        payouts.stream().map(this::toPayout).toList(),
        debt);
  }

  public SettlementPayoutResponse toPayout(SettlementPayout payout) {
    return new SettlementPayoutResponse(
        payout.getId(),
        payout.getAmount(),
        currencyOf(payout.getCurrency()),
        payout.getBankCode(),
        payout.getBankAccountHolder(),
        payout.getBankTransRef(),
        payout.getPaidAt());
  }

  private SettlementHoldResponse toHold(SettlementHold hold) {
    return new SettlementHoldResponse(
        hold.getReasonType().name(), hold.getReferenceId(), hold.getCreatedAt());
  }

  private StatementLineResponse toLine(SettlementLine line) {
    return new StatementLineResponse(
        line.getItemType().name(),
        line.getSessionId(),
        line.getSessionName(),
        line.getSessionStartAt(),
        line.getTicketClassId(),
        line.getTicketClassName(),
        line.getQuantity(),
        line.getUnitPrice(),
        line.getAmount(),
        line.getDescription());
  }

  // payout_amount is org_net_amount; payouts never exceed it, but the API must not go negative.
  private long remainingPayout(Settlement settlement, long paidAmount) {
    return Math.max(settlement.getOrgNetAmount() - paidAmount, 0);
  }

  static String currencyOf(String currency) {
    return currency == null ? DEFAULT_CURRENCY : currency;
  }
}
