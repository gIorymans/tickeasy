package com.tickeasy.analytics.organizer.mapper;

import com.tickeasy.analytics.model.entity.OrganizerDebt;
import com.tickeasy.analytics.model.entity.OrganizerDebtPayment;
import com.tickeasy.analytics.organizer.dto.debt.DebtDetailResponse;
import com.tickeasy.analytics.organizer.dto.debt.DebtPaymentResponse;
import com.tickeasy.analytics.organizer.dto.debt.DebtSummaryResponse;
import java.util.List;
import org.springframework.stereotype.Component;

/** Maps organizer debts and their payments to API responses. */
@Component
public class OrganizerDebtMapper {

  /**
   * @param verifiedAmount sum of the debt's VERIFIED payments
   */
  public DebtSummaryResponse toSummary(OrganizerDebt debt, long verifiedAmount) {
    return new DebtSummaryResponse(
        debt.getId(),
        debt.getSettlementId(),
        debt.getEventId(),
        debt.getAmount(),
        OrganizerSettlementMapper.currencyOf(debt.getCurrency()),
        debt.getReason().name(),
        debt.getStatus().name(),
        verifiedAmount,
        remaining(debt, verifiedAmount),
        debt.getCreatedAt(),
        debt.getSettledAt());
  }

  public DebtDetailResponse toDetail(
      OrganizerDebt debt, long verifiedAmount, List<OrganizerDebtPayment> payments) {
    return new DebtDetailResponse(
        debt.getId(),
        debt.getSettlementId(),
        debt.getEventId(),
        debt.getAmount(),
        OrganizerSettlementMapper.currencyOf(debt.getCurrency()),
        debt.getReason().name(),
        debt.getStatus().name(),
        verifiedAmount,
        remaining(debt, verifiedAmount),
        debt.getCreatedAt(),
        debt.getSettledAt(),
        payments.stream().map(this::toPayment).toList());
  }

  public DebtPaymentResponse toPayment(OrganizerDebtPayment payment) {
    return new DebtPaymentResponse(
        payment.getId(),
        payment.getDebtId(),
        payment.getAmount(),
        OrganizerSettlementMapper.currencyOf(payment.getCurrency()),
        payment.getBankTransRef(),
        payment.getPaidAt(),
        payment.getStatus().name(),
        payment.getRejectedReason(),
        payment.getNote(),
        payment.getRecordedAt(),
        payment.getVerifiedAt());
  }

  /** Remaining amount the organizer still has to pay; zero once the debt is PAID. */
  public long remaining(OrganizerDebt debt, long verifiedAmount) {
    if (debt.getStatus() == OrganizerDebt.Status.PAID) {
      return 0;
    }
    return Math.max(debt.getAmount() - verifiedAmount, 0);
  }
}
