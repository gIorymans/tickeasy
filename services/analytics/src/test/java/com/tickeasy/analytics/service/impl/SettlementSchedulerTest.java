package com.tickeasy.analytics.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.analytics.event.producer.SettlementOutboxPublisher;
import com.tickeasy.analytics.model.entity.Settlement;
import com.tickeasy.analytics.model.entity.SystemParameter;
import com.tickeasy.analytics.repository.SettlementFinancialFactRepository;
import com.tickeasy.analytics.repository.SettlementRepository;
import com.tickeasy.analytics.repository.SystemParameterRepository;
import com.tickeasy.analytics.service.SettlementCalculationService;
import com.tickeasy.analytics.service.SettlementParameterValuesReader;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.outbox.InboxService;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.common.outbox.OutboxWriter;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Consumer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

class SettlementSchedulerTest {

  private static final Instant FIXED_NOW = Instant.parse("2026-11-28T10:00:00Z");

  private SettlementFinancialFactRepository factRepository;
  private SettlementRepository settlementRepository;
  private SettlementCalculationService calculationService;
  private SystemParameterRepository parameterRepository;
  private List<OutboxMessage> outboxMessages;
  private SettlementScheduler scheduler;

  @BeforeEach
  void setUp() {
    factRepository = mock(SettlementFinancialFactRepository.class);
    settlementRepository = mock(SettlementRepository.class);
    calculationService = mock(SettlementCalculationService.class);
    parameterRepository = mock(SystemParameterRepository.class);
    when(parameterRepository.findByParameterGroup("settlement")).thenReturn(List.of());
    outboxMessages = new ArrayList<>();
    OutboxWriter outboxWriter =
        message -> {
          outboxMessages.add(message);
          return UUID.randomUUID();
        };
    Clock clock = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);
    SettlementOutboxPublisher outboxPublisher = new SettlementOutboxPublisher(outboxWriter, clock);
    scheduler =
        new SettlementScheduler(
            factRepository,
            settlementRepository,
            calculationService,
            outboxPublisher,
            new InMemoryInboxService(),
            immediateTransactionTemplate(),
            new SettlementParameterValuesReader(parameterRepository),
            clock);
  }

  @Test
  void calculateEligibleSettlementsScansMissingAndStaleEventsDeduplicatedAndToleratesFailure() {
    UUID eventA = UUID.randomUUID();
    UUID eventB = UUID.randomUUID();
    UUID eventC = UUID.randomUUID();

    when(factRepository.findEventIdsWithoutSettlement()).thenReturn(List.of(eventA, eventB));
    when(factRepository.findEventIdsWithStaleSettlements(any()))
        .thenReturn(List.of(eventB, eventC));
    when(calculationService.tryCalculateIfEligible(eventA))
        .thenThrow(new RuntimeException("transient error"));

    scheduler.calculateEligibleSettlements();

    verify(calculationService, times(1)).tryCalculateIfEligible(eventA);
    verify(calculationService, times(1)).tryCalculateIfEligible(eventB);
    verify(calculationService, times(1)).tryCalculateIfEligible(eventC);
  }

  @Test
  void emitDueRemindersSendsD3AndD15IdempotentlyAndSkipsD15WhenZeroPayout() {
    UUID calculatedId = UUID.randomUUID();
    UUID approvedPositiveId = UUID.randomUUID();
    UUID approvedZeroId = UUID.randomUUID();

    Settlement calculatedDueD3 =
        Settlement.builder()
            .id(calculatedId)
            .eventId(UUID.randomUUID())
            .orgId(UUID.randomUUID())
            .status(Settlement.Status.CALCULATED)
            .orgNetAmount(500_000L)
            .calculatedAt(FIXED_NOW.minus(Duration.ofDays(10)))
            .payoutDueAt(FIXED_NOW.plus(Duration.ofDays(5)))
            .build();
    Settlement approvedPositiveDueD15 =
        Settlement.builder()
            .id(approvedPositiveId)
            .eventId(UUID.randomUUID())
            .orgId(UUID.randomUUID())
            .status(Settlement.Status.APPROVED)
            .orgNetAmount(500_000L)
            .calculatedAt(FIXED_NOW.minus(Duration.ofDays(20)))
            .payoutDueAt(FIXED_NOW)
            .build();
    Settlement approvedZeroDueD15 =
        Settlement.builder()
            .id(approvedZeroId)
            .eventId(UUID.randomUUID())
            .orgId(UUID.randomUUID())
            .status(Settlement.Status.APPROVED)
            .orgNetAmount(0L)
            .calculatedAt(FIXED_NOW.minus(Duration.ofDays(20)))
            .payoutDueAt(FIXED_NOW.minus(Duration.ofDays(1)))
            .build();

    when(settlementRepository.findByStatusIn(any()))
        .thenReturn(List.of(calculatedDueD3, approvedPositiveDueD15, approvedZeroDueD15));

    scheduler.emitDueReminders();
    scheduler.emitDueReminders();

    assertThat(outboxMessages).hasSize(2);
    assertThat(outboxMessages)
        .extracting(OutboxMessage::eventType)
        .containsExactly("SETTLEMENT_REMINDER", "SETTLEMENT_REMINDER");
    @SuppressWarnings("unchecked")
    Map<String, Object> firstPayload = (Map<String, Object>) outboxMessages.get(0).payload();
    @SuppressWarnings("unchecked")
    Map<String, Object> secondPayload = (Map<String, Object>) outboxMessages.get(1).payload();
    assertThat(firstPayload)
        .containsEntry("settlementId", calculatedId)
        .containsEntry("milestone", "D3");
    assertThat(secondPayload)
        .containsEntry("settlementId", approvedPositiveId)
        .containsEntry("milestone", "D15");
  }

  @Test
  void emitDueRemindersUsesZeroDayWindowRightAway() {
    UUID settlementId = UUID.randomUUID();
    when(parameterRepository.findByParameterGroup("settlement"))
        .thenReturn(
            List.of(
                parameter(SettlementParameterValuesReader.SETTLEMENT_REMINDER_BUSINESS_DAYS, 0)));
    when(settlementRepository.findByStatusIn(any()))
        .thenReturn(
            List.of(
                Settlement.builder()
                    .id(settlementId)
                    .eventId(UUID.randomUUID())
                    .orgId(UUID.randomUUID())
                    .status(Settlement.Status.CALCULATED)
                    .orgNetAmount(0L)
                    .calculatedAt(FIXED_NOW)
                    .build()));

    scheduler.emitDueReminders();

    assertThat(outboxMessages).hasSize(1);
    assertThat(outboxMessages.get(0).eventType()).isEqualTo("SETTLEMENT_REMINDER");
    @SuppressWarnings("unchecked")
    Map<String, Object> payload = (Map<String, Object>) outboxMessages.get(0).payload();
    assertThat(payload)
        .containsEntry("settlementId", settlementId)
        .containsEntry("milestone", "D3");
  }

  @Test
  void emitDueRemindersFollowsChangedReminderWindowOnEveryRound() {
    UUID settlementId = UUID.randomUUID();
    when(settlementRepository.findByStatusIn(any()))
        .thenReturn(
            List.of(
                Settlement.builder()
                    .id(settlementId)
                    .eventId(UUID.randomUUID())
                    .orgId(UUID.randomUUID())
                    .status(Settlement.Status.CALCULATED)
                    .orgNetAmount(0L)
                    .calculatedAt(FIXED_NOW.minus(Duration.ofDays(4)))
                    .build()));
    when(parameterRepository.findByParameterGroup("settlement"))
        .thenReturn(
            List.of(
                parameter(SettlementParameterValuesReader.SETTLEMENT_REMINDER_BUSINESS_DAYS, 5)));

    scheduler.emitDueReminders();
    assertThat(outboxMessages).isEmpty();

    when(parameterRepository.findByParameterGroup("settlement"))
        .thenReturn(
            List.of(
                parameter(SettlementParameterValuesReader.SETTLEMENT_REMINDER_BUSINESS_DAYS, 3)));
    scheduler.emitDueReminders();
    scheduler.emitDueReminders();

    assertThat(outboxMessages).hasSize(1);
    @SuppressWarnings("unchecked")
    Map<String, Object> payload = (Map<String, Object>) outboxMessages.get(0).payload();
    assertThat(payload)
        .containsEntry("settlementId", settlementId)
        .containsEntry("milestone", "D3");
  }

  @Test
  void emitDueRemindersSkipsMilestoneForSettlementsThatAreNotCalculated() {
    when(parameterRepository.findByParameterGroup("settlement"))
        .thenReturn(
            List.of(
                parameter(SettlementParameterValuesReader.SETTLEMENT_REMINDER_BUSINESS_DAYS, 0)));
    when(settlementRepository.findByStatusIn(any()))
        .thenReturn(
            List.of(
                Settlement.builder()
                    .id(UUID.randomUUID())
                    .eventId(UUID.randomUUID())
                    .orgId(UUID.randomUUID())
                    .status(Settlement.Status.ON_HOLD)
                    .orgNetAmount(0L)
                    .calculatedAt(FIXED_NOW.minus(Duration.ofDays(30)))
                    .build()));

    scheduler.emitDueReminders();

    assertThat(outboxMessages).isEmpty();
  }

  private static SystemParameter parameter(String key, int value) {
    return SystemParameter.builder()
        .id(UUID.randomUUID())
        .parameterGroup("settlement")
        .parameterKey(key)
        .value(value)
        .updatedAt(FIXED_NOW)
        .build();
  }

  private static TransactionTemplate immediateTransactionTemplate() {
    return new TransactionTemplate(
        new PlatformTransactionManager() {
          @Override
          public TransactionStatus getTransaction(TransactionDefinition definition) {
            return new SimpleTransactionStatus();
          }

          @Override
          public void commit(TransactionStatus status) {}

          @Override
          public void rollback(TransactionStatus status) {}
        });
  }

  private static final class InMemoryInboxService implements InboxService {
    private final Set<String> processed = new HashSet<>();

    @Override
    public boolean processOnce(
        String consumer, EventEnvelope envelope, Consumer<EventEnvelope> handler) {
      String key = consumer + ":" + envelope.eventId();
      if (!processed.add(key)) {
        return false;
      }
      handler.accept(envelope);
      return true;
    }

    @Override
    public boolean markProcessed(String consumer, UUID eventId, String eventType) {
      return processed.add(consumer + ":" + eventId);
    }
  }
}
