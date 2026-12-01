package com.tickeasy.analytics.service.support;

import com.tickeasy.analytics.model.dto.debt.AdminDebtDetailResponse;
import com.tickeasy.analytics.model.dto.debt.AdminDebtPaymentResponse;
import com.tickeasy.analytics.model.dto.debt.AdminDebtSummaryResponse;
import com.tickeasy.analytics.model.entity.OrganizerDebt;
import com.tickeasy.analytics.model.entity.OrganizerDebtPayment;
import com.tickeasy.analytics.model.entity.Settlement;
import com.tickeasy.analytics.storage.DebtProofUrlResolver;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class AdminDebtMapper {

  private static final String DEFAULT_CURRENCY = "VND";

  private final DebtProofUrlResolver proofUrlResolver;

  public AdminDebtSummaryResponse toSummary(
      OrganizerDebt debt, long verifiedAmount, Settlement settlement) {
    return new AdminDebtSummaryResponse(
        debt.getId(),
        debt.getSettlementId(),
        settlement == null ? null : settlement.getSettlementNumber(),
        debt.getOrgId(),
        settlement == null ? null : settlement.getOrganizerName(),
        debt.getEventId(),
        settlement == null ? null : settlement.getEventNameVi(),
        settlement == null ? null : settlement.getEventNameEn(),
        debt.getAmount(),
        currencyOf(debt.getCurrency()),
        debt.getReason().name(),
        debt.getStatus().name(),
        verifiedAmount,
        remaining(debt, verifiedAmount),
        debt.getCreatedAt(),
        debt.getSettledAt());
  }

  public AdminDebtDetailResponse toDetail(
      OrganizerDebt debt,
      long verifiedAmount,
      List<OrganizerDebtPayment> payments,
      Settlement settlement) {
    return new AdminDebtDetailResponse(
        debt.getId(),
        debt.getSettlementId(),
        settlement == null ? null : settlement.getSettlementNumber(),
        debt.getOrgId(),
        settlement == null ? null : settlement.getOrganizerName(),
        debt.getEventId(),
        settlement == null ? null : settlement.getEventNameVi(),
        settlement == null ? null : settlement.getEventNameEn(),
        debt.getAmount(),
        currencyOf(debt.getCurrency()),
        debt.getReason().name(),
        debt.getStatus().name(),
        verifiedAmount,
        remaining(debt, verifiedAmount),
        debt.getCreatedAt(),
        debt.getSettledAt(),
        debt.getNote(),
        payments.stream().map(this::toPayment).toList());
  }

  public AdminDebtPaymentResponse toPayment(OrganizerDebtPayment payment) {
    return new AdminDebtPaymentResponse(
        payment.getId(),
        payment.getDebtId(),
        payment.getAmount(),
        currencyOf(payment.getCurrency()),
        payment.getBankTransRef(),
        payment.getProofFileKey(),
        proofUrlResolver.createDownloadUrl(payment.getProofFileKey()),
        payment.getPaidAt(),
        payment.getStatus().name(),
        payment.getSubmittedBy(),
        payment.getVerifiedBy(),
        payment.getVerifiedAt(),
        payment.getRejectedReason(),
        payment.getRecordedAt(),
        payment.getNote());
  }

  public long remaining(OrganizerDebt debt, long verifiedAmount) {
    if (debt.getStatus() == OrganizerDebt.Status.PAID) {
      return 0L;
    }
    return Math.max(debt.getAmount() - verifiedAmount, 0L);
  }

  private static String currencyOf(String currency) {
    return currency == null || currency.isBlank() ? DEFAULT_CURRENCY : currency;
  }
}
