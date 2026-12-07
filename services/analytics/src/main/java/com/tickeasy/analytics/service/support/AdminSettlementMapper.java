package com.tickeasy.analytics.service.support;

import com.tickeasy.analytics.model.dto.debt.AdminDebtSummaryResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementDetailResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementHoldResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementLineResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementNoteResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementPayoutResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementRevocationResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementSummaryResponse;
import com.tickeasy.analytics.model.entity.Settlement;
import com.tickeasy.analytics.model.entity.SettlementApprovalRevocation;
import com.tickeasy.analytics.model.entity.SettlementHold;
import com.tickeasy.analytics.model.entity.SettlementLine;
import com.tickeasy.analytics.model.entity.SettlementNote;
import com.tickeasy.analytics.model.entity.SettlementPayout;
import com.tickeasy.analytics.storage.ProofUrlResolver;
import java.util.Comparator;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class AdminSettlementMapper {

  private static final String DEFAULT_CURRENCY = "VND";

  private static final List<SettlementLine.Type> STATEMENT_ORDER =
      List.of(
          SettlementLine.Type.TICKET_SALE,
          SettlementLine.Type.ORGANIZER_FUNDED_DISCOUNT,
          SettlementLine.Type.PLATFORM_FUNDED_DISCOUNT,
          SettlementLine.Type.PLATFORM_MARKETING_SUBSIDY,
          SettlementLine.Type.PLATFORM_FEE,
          SettlementLine.Type.GATEWAY_PAYMENT_FEE,
          SettlementLine.Type.GATEWAY_REFUND_FEE,
          SettlementLine.Type.REFUND_TO_BUYER,
          SettlementLine.Type.BUYER_CANCELLATION_RETENTION,
          SettlementLine.Type.ORGANIZER_CANCELLATION_LIABILITY);

  private static final Comparator<SettlementLine> LINE_ORDER =
      Comparator.<SettlementLine>comparingInt(line -> STATEMENT_ORDER.indexOf(line.getItemType()))
          .thenComparing(
              SettlementLine::getSessionStartAt, Comparator.nullsFirst(Comparator.naturalOrder()))
          .thenComparing(
              SettlementLine::getTicketClassName, Comparator.nullsFirst(Comparator.naturalOrder()))
          .thenComparing(SettlementLine::getId);

  private final ProofUrlResolver proofUrlResolver;

  public AdminSettlementSummaryResponse toSummary(
      Settlement settlement, long paidAmount, long activeHoldCount) {
    return new AdminSettlementSummaryResponse(
        settlement.getId(),
        settlement.getSettlementNumber(),
        settlement.getEventId(),
        settlement.getEventNameVi(),
        settlement.getEventNameEn(),
        settlement.getOrgId(),
        settlement.getOrganizerName(),
        settlement.getStatus().name(),
        currencyOf(settlement.getCurrency()),
        settlement.getGrossAmount(),
        settlement.getOrgNetAmount(),
        settlement.getDebtAmount(),
        paidAmount,
        remainingPayout(settlement, paidAmount),
        activeHoldCount,
        settlement.getCalculatedAt(),
        settlement.getFinalizedAt(),
        settlement.getPayoutDueAt(),
        settlement.getLastSessionEndsAt(),
        settlement.getCreatedAt());
  }

  public AdminSettlementDetailResponse toDetail(
      Settlement settlement,
      long paidAmount,
      List<SettlementLine> lines,
      List<SettlementHold> holds,
      List<SettlementPayout> payouts,
      List<SettlementApprovalRevocation> revocations,
      List<SettlementNote> notes,
      AdminDebtSummaryResponse debt) {
    return new AdminSettlementDetailResponse(
        settlement.getId(),
        settlement.getSettlementNumber(),
        settlement.getEventId(),
        settlement.getEventNameVi(),
        settlement.getEventNameEn(),
        settlement.getOrgId(),
        settlement.getOrganizerName(),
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
        settlement.getApprovedBy(),
        settlement.getFinalizedAt(),
        settlement.getCalculatedAt(),
        settlement.getPayoutDueAt(),
        settlement.getLastSessionEndsAt(),
        settlement.getOnHoldReason(),
        settlement.getCreatedAt(),
        lines.stream().sorted(LINE_ORDER).map(this::toLine).toList(),
        holds.stream().map(this::toHold).toList(),
        payouts.stream().map(this::toPayout).toList(),
        revocations.stream().map(this::toRevocation).toList(),
        notes.stream().map(this::toNote).toList(),
        debt);
  }

  public AdminSettlementLineResponse toLine(SettlementLine line) {
    return new AdminSettlementLineResponse(
        line.getId(),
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

  public AdminSettlementHoldResponse toHold(SettlementHold hold) {
    return new AdminSettlementHoldResponse(
        hold.getId(),
        hold.getSettlementId(),
        hold.getReasonType().name(),
        hold.getReferenceId(),
        hold.getStatus().name(),
        hold.getNote(),
        hold.getCreatedBy(),
        hold.getCreatedAt(),
        hold.getReleasedAt());
  }

  public AdminSettlementPayoutResponse toPayout(SettlementPayout payout) {
    return new AdminSettlementPayoutResponse(
        payout.getId(),
        payout.getSettlementId(),
        payout.getAmount(),
        currencyOf(payout.getCurrency()),
        payout.getBankCode(),
        payout.getBankAccountHolder(),
        payout.getBankTransRef(),
        payout.getProofFileKey(),
        proofUrlResolver.createDownloadUrl(payout.getProofFileKey()),
        payout.getPaidAt(),
        payout.getRecordedBy(),
        payout.getRecordedAt(),
        payout.getNote());
  }

  public AdminSettlementRevocationResponse toRevocation(SettlementApprovalRevocation revocation) {
    return new AdminSettlementRevocationResponse(
        revocation.getId(),
        revocation.getApprovedBy(),
        revocation.getApprovedAt(),
        revocation.getRevokedAt(),
        revocation.getRevokeReason(),
        revocation.getRefundRequestId());
  }

  public AdminSettlementNoteResponse toNote(SettlementNote note) {
    return new AdminSettlementNoteResponse(
        note.getId(),
        note.getSettlementId(),
        note.getAuthorId(),
        note.getContent(),
        note.getCreatedAt());
  }

  private static long remainingPayout(Settlement settlement, long paidAmount) {
    return Math.max(settlement.getOrgNetAmount() - paidAmount, 0L);
  }

  private static String currencyOf(String currency) {
    return currency == null || currency.isBlank() ? DEFAULT_CURRENCY : currency;
  }
}
