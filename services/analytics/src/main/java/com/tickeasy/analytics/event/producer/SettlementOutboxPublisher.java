package com.tickeasy.analytics.event.producer;

import com.tickeasy.analytics.model.entity.OrganizerDebt;
import com.tickeasy.analytics.model.entity.OrganizerDebtPayment;
import com.tickeasy.analytics.model.entity.Settlement;
import com.tickeasy.analytics.model.entity.SettlementPayout;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.common.outbox.OutboxWriter;
import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class SettlementOutboxPublisher {

  private static final int EVENT_VERSION = 1;
  private static final String DEFAULT_CURRENCY = "VND";

  private final OutboxWriter outboxWriter;
  private final Clock clock;

  public void publishRefundFundingAvailable(
      UUID refundBatchId,
      UUID refundRequestId,
      UUID catalogEventId,
      UUID orgId,
      UUID settlementId,
      String causationId) {
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("refundBatchId", refundBatchId);
    payload.put("refundRequestId", refundRequestId);
    payload.put("catalogEventId", catalogEventId);
    payload.put("orgId", orgId);
    payload.put("settlementId", settlementId);
    payload.put("confirmedAt", Instant.now(clock));

    outboxWriter.write(
        OutboxMessage.builder()
            .topic(KafkaTopics.SETTLEMENT_TOPIC)
            .aggregateType("REFUND_REQUEST")
            .aggregateId(refundRequestId.toString())
            .eventType("REFUND_FUNDING_AVAILABLE")
            .eventVersion(EVENT_VERSION)
            .payload(payload)
            .causationId(causationId)
            .build());
  }

  public void publishSettlementCalculated(Settlement settlement, long paidAmount) {
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("settlementId", settlement.getId());
    payload.put("catalogEventId", settlement.getEventId());
    payload.put("orgId", settlement.getOrgId());
    payload.put("status", settlement.getStatus().name());
    payload.put("grossAmount", settlement.getGrossAmount());
    payload.put("organizerReceivableAmount", settlement.getOrganizerReceivableAmount());
    payload.put("organizerLiabilityAmount", settlement.getOrganizerLiabilityAmount());
    payload.put("payoutAmount", settlement.getOrgNetAmount());
    payload.put("debtAmount", settlement.getDebtAmount());
    payload.put("paidAmount", paidAmount);
    payload.put("currency", currencyOf(settlement.getCurrency()));
    payload.put("calculatedAt", settlement.getCalculatedAt());
    payload.put("payoutDueAt", settlement.getPayoutDueAt());

    outboxWriter.write(
        OutboxMessage.builder()
            .topic(KafkaTopics.SETTLEMENT_TOPIC)
            .aggregateType("SETTLEMENT")
            .aggregateId(settlement.getId().toString())
            .eventType("SETTLEMENT_CALCULATED")
            .eventVersion(EVENT_VERSION)
            .payload(payload)
            .build());
  }

  public void publishSettlementApproved(Settlement settlement) {
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("settlementId", settlement.getId());
    payload.put("catalogEventId", settlement.getEventId());
    payload.put("orgId", settlement.getOrgId());
    payload.put("payoutAmount", settlement.getOrgNetAmount());
    payload.put("debtAmount", settlement.getDebtAmount());
    payload.put("currency", currencyOf(settlement.getCurrency()));
    payload.put("approvedBy", settlement.getApprovedBy());
    payload.put("approvedAt", settlement.getFinalizedAt());

    outboxWriter.write(
        OutboxMessage.builder()
            .topic(KafkaTopics.SETTLEMENT_TOPIC)
            .aggregateType("SETTLEMENT")
            .aggregateId(settlement.getId().toString())
            .eventType("SETTLEMENT_APPROVED")
            .eventVersion(EVENT_VERSION)
            .payload(payload)
            .build());
  }

  public void publishSettlementPartiallyPaid(
      Settlement settlement, SettlementPayout payout, long paidAmount, long remainingPayoutAmount) {
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("settlementId", settlement.getId());
    payload.put("catalogEventId", settlement.getEventId());
    payload.put("orgId", settlement.getOrgId());
    payload.put("payoutId", payout.getId());
    payload.put("amount", payout.getAmount());
    payload.put("paidAmount", paidAmount);
    payload.put("remainingPayoutAmount", remainingPayoutAmount);
    payload.put("currency", currencyOf(settlement.getCurrency()));
    payload.put("bankTransRef", payout.getBankTransRef());
    payload.put("paidAt", payout.getPaidAt());

    outboxWriter.write(
        OutboxMessage.builder()
            .topic(KafkaTopics.SETTLEMENT_TOPIC)
            .aggregateType("SETTLEMENT")
            .aggregateId(settlement.getId().toString())
            .eventType("SETTLEMENT_PARTIALLY_PAID")
            .eventVersion(EVENT_VERSION)
            .payload(payload)
            .build());
  }

  public void publishSettlementPaid(
      Settlement settlement, SettlementPayout payout, long paidAmount) {
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("settlementId", settlement.getId());
    payload.put("catalogEventId", settlement.getEventId());
    payload.put("orgId", settlement.getOrgId());
    payload.put("payoutId", payout.getId());
    payload.put("amount", payout.getAmount());
    payload.put("paidAmount", paidAmount);
    payload.put("currency", currencyOf(settlement.getCurrency()));
    payload.put("bankTransRef", payout.getBankTransRef());
    payload.put("paidAt", payout.getPaidAt());

    outboxWriter.write(
        OutboxMessage.builder()
            .topic(KafkaTopics.SETTLEMENT_TOPIC)
            .aggregateType("SETTLEMENT")
            .aggregateId(settlement.getId().toString())
            .eventType("SETTLEMENT_PAID")
            .eventVersion(EVENT_VERSION)
            .payload(payload)
            .build());
  }

  public void publishOrganizerDebtCreated(OrganizerDebt debt) {
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("debtId", debt.getId());
    payload.put("settlementId", debt.getSettlementId());
    payload.put("orgId", debt.getOrgId());
    payload.put("catalogEventId", debt.getEventId());
    payload.put("amount", debt.getAmount());
    payload.put("currency", currencyOf(debt.getCurrency()));
    payload.put("reason", debt.getReason().name());
    payload.put("createdAt", debt.getCreatedAt());

    outboxWriter.write(
        OutboxMessage.builder()
            .topic(KafkaTopics.SETTLEMENT_TOPIC)
            .aggregateType("ORGANIZER_DEBT")
            .aggregateId(debt.getId().toString())
            .eventType("ORGANIZER_DEBT_CREATED")
            .eventVersion(EVENT_VERSION)
            .payload(payload)
            .build());
  }

  public void publishOrganizerDebtPaid(OrganizerDebt debt, OrganizerDebtPayment payment) {
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("debtId", debt.getId());
    payload.put("settlementId", debt.getSettlementId());
    payload.put("paymentId", payment.getId());
    payload.put("orgId", debt.getOrgId());
    payload.put("catalogEventId", debt.getEventId());
    payload.put("amount", payment.getAmount());
    payload.put("currency", currencyOf(debt.getCurrency()));
    payload.put("bankTransRef", payment.getBankTransRef());
    payload.put("verifiedBy", payment.getVerifiedBy());
    payload.put("verifiedAt", payment.getVerifiedAt());

    outboxWriter.write(
        OutboxMessage.builder()
            .topic(KafkaTopics.SETTLEMENT_TOPIC)
            .aggregateType("ORGANIZER_DEBT")
            .aggregateId(debt.getId().toString())
            .eventType("ORGANIZER_DEBT_PAID")
            .eventVersion(EVENT_VERSION)
            .payload(payload)
            .build());
  }

  public void publishSettlementReminder(Settlement settlement, String milestone) {
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("settlementId", settlement.getId());
    payload.put("catalogEventId", settlement.getEventId());
    payload.put("orgId", settlement.getOrgId());
    payload.put("milestone", milestone);
    payload.put("status", settlement.getStatus().name());
    payload.put("payoutDueAt", settlement.getPayoutDueAt());
    payload.put("remindedAt", Instant.now(clock));

    outboxWriter.write(
        OutboxMessage.builder()
            .topic(KafkaTopics.SETTLEMENT_TOPIC)
            .aggregateType("SETTLEMENT")
            .aggregateId(settlement.getId().toString())
            .eventType("SETTLEMENT_REMINDER")
            .eventVersion(EVENT_VERSION)
            .payload(payload)
            .build());
  }

  private static String currencyOf(String currency) {
    return currency == null || currency.isBlank() ? DEFAULT_CURRENCY : currency;
  }
}
