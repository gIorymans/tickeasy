package com.tickeasy.analytics.service.impl;

import com.tickeasy.analytics.event.producer.SettlementOutboxPublisher;
import com.tickeasy.analytics.model.entity.Settlement;
import com.tickeasy.analytics.repository.SettlementFinancialFactRepository;
import com.tickeasy.analytics.repository.SettlementRepository;
import com.tickeasy.analytics.service.SettlementCalculationService;
import com.tickeasy.analytics.service.SettlementParameterValuesReader;
import com.tickeasy.common.outbox.InboxService;
import com.tickeasy.common.util.BusinessDays;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

@Slf4j
@Component
@RequiredArgsConstructor
public class SettlementScheduler {

  private static final String REMINDER_CONSUMER = "analytics.settlement-reminder";
  private static final String EVENT_TYPE_REMINDER = "SETTLEMENT_REMINDER";
  private static final String MILESTONE_D3 = "D3";
  private static final String MILESTONE_D15 = "D15";
  private static final List<Settlement.Status> RECALCULABLE_STATUSES =
      List.of(Settlement.Status.CALCULATED, Settlement.Status.ON_HOLD);
  private static final List<Settlement.Status> ACTIVE_REMINDER_STATUSES =
      List.of(
          Settlement.Status.CALCULATED,
          Settlement.Status.ON_HOLD,
          Settlement.Status.APPROVED,
          Settlement.Status.PARTIALLY_PAID);

  private final SettlementFinancialFactRepository factRepository;
  private final SettlementRepository settlementRepository;
  private final SettlementCalculationService settlementCalculationService;
  private final SettlementOutboxPublisher outboxPublisher;
  private final InboxService inboxService;
  private final TransactionTemplate transactionTemplate;
  private final SettlementParameterValuesReader settlementParameterValuesReader;
  private final Clock clock;

  @Scheduled(
      fixedDelayString = "${tickeasy.analytics.scheduling.settlement-calculation-delay-ms:300000}")
  public void calculateEligibleSettlements() {
    try {
      settlementCalculationService.backfillLastSessionEnds();
      settlementCalculationService.backfillTicketClassLines();
    } catch (RuntimeException ex) {
      log.warn("Settlement backfill skipped", ex);
    }
    Set<UUID> eventIds = new LinkedHashSet<>(factRepository.findEventIdsWithoutSettlement());
    eventIds.addAll(factRepository.findEventIdsWithStaleSettlements(RECALCULABLE_STATUSES));
    for (UUID eventId : eventIds) {
      try {
        settlementCalculationService.tryCalculateIfEligible(eventId);
      } catch (RuntimeException ex) {
        log.warn("Scheduled settlement calculation skipped for event {}", eventId, ex);
      }
    }
  }

  @Scheduled(
      fixedDelayString = "${tickeasy.analytics.scheduling.settlement-reminder-delay-ms:3600000}")
  public void emitDueReminders() {
    Instant now = Instant.now(clock);
    int reminderBusinessDays =
        settlementParameterValuesReader.readInt(
            SettlementParameterValuesReader.SETTLEMENT_REMINDER_BUSINESS_DAYS);
    List<Settlement> settlements = settlementRepository.findByStatusIn(ACTIVE_REMINDER_STATUSES);
    for (Settlement settlement : settlements) {
      if (settlement.getStatus() == Settlement.Status.CALCULATED
          && settlement.getCalculatedAt() != null
          && !BusinessDays.plus(settlement.getCalculatedAt(), reminderBusinessDays).isAfter(now)) {
        emitReminderIdempotently(settlement, MILESTONE_D3);
      }
      if (settlement.getOrgNetAmount() > 0L
          && settlement.getPayoutDueAt() != null
          && !settlement.getPayoutDueAt().isAfter(now)) {
        emitReminderIdempotently(settlement, MILESTONE_D15);
      }
    }
  }

  private void emitReminderIdempotently(Settlement settlement, String milestone) {
    UUID reminderEventId =
        UUID.nameUUIDFromBytes(
            (settlement.getId() + ":" + milestone).getBytes(StandardCharsets.UTF_8));
    transactionTemplate.executeWithoutResult(
        status -> {
          if (inboxService.markProcessed(REMINDER_CONSUMER, reminderEventId, EVENT_TYPE_REMINDER)) {
            outboxPublisher.publishSettlementReminder(settlement, milestone);
          }
        });
  }
}
