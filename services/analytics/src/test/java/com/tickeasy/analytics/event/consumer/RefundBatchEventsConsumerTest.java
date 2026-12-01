package com.tickeasy.analytics.event.consumer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.tickeasy.analytics.event.producer.SettlementOutboxPublisher;
import com.tickeasy.analytics.model.entity.Settlement;
import com.tickeasy.analytics.model.entity.SettlementHold;
import com.tickeasy.analytics.repository.SettlementHoldRepository;
import com.tickeasy.analytics.repository.SettlementPayoutRepository;
import com.tickeasy.analytics.repository.SettlementRepository;
import com.tickeasy.analytics.service.SettlementCalculationService;
import com.tickeasy.analytics.service.SettlementHoldService;
import com.tickeasy.analytics.service.support.SettlementNameResolver;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.outbox.InboxService;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.common.outbox.OutboxWriter;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Consumer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;

class RefundBatchEventsConsumerTest {

  private static final UUID EVENT_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID ORG_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID SESSION_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final UUID SETTLEMENT_ID = UUID.fromString("44444444-4444-4444-8444-444444444444");
  private static final UUID REFUND_REQUEST_ID =
      UUID.fromString("55555555-5555-4555-8555-555555555555");
  private static final UUID REFUND_BATCH_ID =
      UUID.fromString("66666666-6666-4666-8666-666666666666");
  private static final Instant FIXED_NOW = Instant.parse("2026-11-28T10:00:00Z");

  private ObjectMapper objectMapper;
  private EnvelopePayloadReader payloadReader;
  private SettlementOutboxPublisher outboxPublisher;
  private SettlementRepository settlementRepository;
  private SettlementHoldRepository holdRepository;
  private SettlementPayoutRepository payoutRepository;
  private SettlementHoldService settlementHoldService;
  private SettlementCalculationService calculationService;
  private List<OutboxMessage> outboxMessages;
  private RefundBatchEventsConsumer batchConsumer;
  private RefundRequestEventsConsumer requestConsumer;

  @BeforeEach
  void setUp() {
    objectMapper = JsonMapper.builder().addModule(new JavaTimeModule()).build();
    Validator validator = Validation.buildDefaultValidatorFactory().getValidator();
    payloadReader = new EnvelopePayloadReader(objectMapper, validator);
    InboxService inboxService = new InMemoryInboxService();
    settlementRepository = mock(SettlementRepository.class);
    holdRepository = mock(SettlementHoldRepository.class);
    payoutRepository = mock(SettlementPayoutRepository.class);
    settlementHoldService = mock(SettlementHoldService.class);
    calculationService = mock(SettlementCalculationService.class);
    outboxMessages = new ArrayList<>();
    OutboxWriter outboxWriter =
        msg -> {
          outboxMessages.add(msg);
          return UUID.randomUUID();
        };
    Clock clock = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);
    outboxPublisher = new SettlementOutboxPublisher(outboxWriter, clock);

    batchConsumer =
        new RefundBatchEventsConsumer(
            objectMapper,
            inboxService,
            payloadReader,
            settlementRepository,
            holdRepository,
            payoutRepository,
            settlementHoldService,
            outboxPublisher,
            calculationService);
    requestConsumer =
        new RefundRequestEventsConsumer(
            objectMapper, inboxService, payloadReader, settlementHoldService);
  }

  @Test
  void refundBatchPreparedEmitsFundingAvailableWhenNoSettlementOrActiveHoldAndZeroPaid()
      throws Exception {
    when(settlementRepository.findByEventIdForUpdate(EVENT_ID)).thenReturn(Optional.empty());
    String json = buildPreparedEnvelope(UUID.randomUUID());

    batchConsumer.onOrderEvent(json);
    batchConsumer.onOrderEvent(json);

    assertThat(outboxMessages).hasSize(1);
    assertThat(outboxMessages.get(0).eventType()).isEqualTo("REFUND_FUNDING_AVAILABLE");

    outboxMessages.clear();
    Settlement settlement =
        Settlement.builder()
            .id(SETTLEMENT_ID)
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .status(Settlement.Status.ON_HOLD)
            .build();
    when(settlementRepository.findByEventIdForUpdate(EVENT_ID)).thenReturn(Optional.of(settlement));
    when(payoutRepository.sumAmountBySettlementId(SETTLEMENT_ID)).thenReturn(0L);
    when(holdRepository.existsBySettlementIdAndReasonTypeAndReferenceIdAndStatus(
            SETTLEMENT_ID,
            SettlementHold.ReasonType.REFUND_REQUEST,
            REFUND_REQUEST_ID,
            SettlementHold.Status.ACTIVE))
        .thenReturn(true);

    batchConsumer.onOrderEvent(buildPreparedEnvelope(UUID.randomUUID()));
    assertThat(outboxMessages).hasSize(1);

    outboxMessages.clear();
    when(payoutRepository.sumAmountBySettlementId(SETTLEMENT_ID)).thenReturn(100_000L);
    batchConsumer.onOrderEvent(buildPreparedEnvelope(UUID.randomUUID()));
    assertThat(outboxMessages).isEmpty();

    when(payoutRepository.sumAmountBySettlementId(SETTLEMENT_ID)).thenReturn(0L);
    when(holdRepository.existsBySettlementIdAndReasonTypeAndReferenceIdAndStatus(
            SETTLEMENT_ID,
            SettlementHold.ReasonType.REFUND_REQUEST,
            REFUND_REQUEST_ID,
            SettlementHold.Status.ACTIVE))
        .thenReturn(false);
    batchConsumer.onOrderEvent(buildPreparedEnvelope(UUID.randomUUID()));
    assertThat(outboxMessages).isEmpty();
  }

  @Test
  void refundBatchActionRequiredEnsuresHoldRemainsActive() throws Exception {
    Settlement settlement =
        Settlement.builder()
            .id(SETTLEMENT_ID)
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .status(Settlement.Status.CALCULATED)
            .build();
    when(settlementRepository.findByEventIdForUpdate(EVENT_ID)).thenReturn(Optional.of(settlement));
    when(holdRepository.existsBySettlementIdAndReasonTypeAndReferenceIdAndStatus(
            SETTLEMENT_ID,
            SettlementHold.ReasonType.REFUND_REQUEST,
            REFUND_REQUEST_ID,
            SettlementHold.Status.ACTIVE))
        .thenReturn(false);
    when(payoutRepository.sumAmountBySettlementId(SETTLEMENT_ID)).thenReturn(0L);

    batchConsumer.onOrderEvent(buildActionRequiredEnvelope(UUID.randomUUID()));

    verify(settlementHoldService).placeRefundHold(ORG_ID, EVENT_ID, REFUND_REQUEST_ID);
  }

  @Test
  void refundBatchCompletedReleasesHoldAndTriggersCalculationEvenIfTransientError()
      throws Exception {
    when(settlementHoldService.releaseRefundHold(REFUND_REQUEST_ID))
        .thenReturn(new SettlementHoldService.ReleasedHold(false, null, null));
    when(calculationService.tryCalculateIfEligible(EVENT_ID))
        .thenThrow(new BusinessException(ErrorCode.ANALYTICS_CATALOG_UNAVAILABLE));

    String json = buildCompletedEnvelope(UUID.randomUUID());
    batchConsumer.onOrderEvent(json);
    batchConsumer.onOrderEvent(json);

    verify(settlementHoldService, times(1)).releaseRefundHold(REFUND_REQUEST_ID);
    verify(calculationService, never()).calculateForEvent(any(), any());
    verify(calculationService, never()).calculateForEvent(any(), any(), any());
    verify(calculationService, times(1)).tryCalculateIfEligible(EVENT_ID);
  }

  @Test
  void refundBatchCompletedRecalculatesImmediatelyWhenExistingSettlementReleased()
      throws Exception {
    SettlementNameResolver.SettlementNames names =
        new SettlementNameResolver.SettlementNames("Vi", "En", "Org");
    when(calculationService.resolveMissingNames(EVENT_ID)).thenReturn(names);
    when(settlementHoldService.releaseRefundHold(REFUND_REQUEST_ID))
        .thenReturn(new SettlementHoldService.ReleasedHold(true, SETTLEMENT_ID, "CALCULATED"));

    batchConsumer.onOrderEvent(buildCompletedEnvelope(UUID.randomUUID()));

    verify(settlementHoldService, times(1)).releaseRefundHold(REFUND_REQUEST_ID);
    verify(calculationService, times(1)).calculateForEvent(EVENT_ID, null, names);
    verify(calculationService, never()).tryCalculateIfEligible(any());
  }

  @Test
  void refundBatchCompletedResolvesNamesBeforeOpeningInboxTransaction() throws Exception {
    InboxService inboxService = mock(InboxService.class);
    when(inboxService.processOnce(eq("analytics.refund-batch-events"), any(), any()))
        .thenAnswer(
            invocation -> {
              Consumer<EventEnvelope> handler = invocation.getArgument(2);
              handler.accept(invocation.getArgument(1));
              return true;
            });
    RefundBatchEventsConsumer consumer =
        new RefundBatchEventsConsumer(
            objectMapper,
            inboxService,
            payloadReader,
            settlementRepository,
            holdRepository,
            payoutRepository,
            settlementHoldService,
            outboxPublisher,
            calculationService);
    SettlementNameResolver.SettlementNames names =
        new SettlementNameResolver.SettlementNames("Vi", "En", "Org");
    when(calculationService.resolveMissingNames(EVENT_ID)).thenReturn(names);
    when(settlementHoldService.releaseRefundHold(REFUND_REQUEST_ID))
        .thenReturn(new SettlementHoldService.ReleasedHold(true, SETTLEMENT_ID, "CALCULATED"));

    consumer.onOrderEvent(buildCompletedEnvelope(UUID.randomUUID()));

    InOrder ordered = inOrder(calculationService, inboxService);
    ordered.verify(calculationService).resolveMissingNames(EVENT_ID);
    ordered.verify(inboxService).processOnce(anyString(), any(), any());
    ordered.verify(calculationService).calculateForEvent(EVENT_ID, null, names);
  }

  @Test
  void refundRequestConsumerPlacesHoldIdempotentlyAndRejectsBadVersion() throws Exception {
    String json = buildRefundApprovedEnvelope(UUID.randomUUID());
    requestConsumer.onRefundRequestEvent(json);
    requestConsumer.onRefundRequestEvent(json);

    verify(settlementHoldService, times(1)).placeRefundHold(ORG_ID, EVENT_ID, REFUND_REQUEST_ID);
    verify(calculationService, never()).tryCalculateIfEligible(any());

    EventEnvelope badVersion =
        new EventEnvelope(
            UUID.randomUUID(),
            "ORGANIZER_REFUND_APPROVED",
            2,
            FIXED_NOW,
            "catalog-service",
            null,
            null,
            objectMapper.createObjectNode());
    String badJson = objectMapper.writeValueAsString(badVersion);
    assertThatThrownBy(() -> requestConsumer.onRefundRequestEvent(badJson))
        .isInstanceOf(IllegalArgumentException.class);
  }

  private String buildPreparedEnvelope(UUID eventId) throws Exception {
    Map<String, Object> payload =
        Map.ofEntries(
            Map.entry("refundBatchId", REFUND_BATCH_ID.toString()),
            Map.entry("refundRequestId", REFUND_REQUEST_ID.toString()),
            Map.entry("catalogEventId", EVENT_ID.toString()),
            Map.entry("orgId", ORG_ID.toString()),
            Map.entry("sessionIds", List.of(SESSION_ID.toString())),
            Map.entry("reasonType", "SESSION_CANCELLED"),
            Map.entry("totalItems", 10),
            Map.entry("totalTargetRefundAmount", 5_000_000L),
            Map.entry("totalAdditionalRefundAmount", 5_000_000L),
            Map.entry("currency", "VND"),
            Map.entry("preparedAt", FIXED_NOW.toString()));
    return wrapEnvelope(eventId, "REFUND_BATCH_PREPARED", "booking-service", payload);
  }

  private String buildActionRequiredEnvelope(UUID eventId) throws Exception {
    Map<String, Object> payload =
        Map.of(
            "refundBatchId", REFUND_BATCH_ID.toString(),
            "refundRequestId", REFUND_REQUEST_ID.toString(),
            "catalogEventId", EVENT_ID.toString(),
            "orgId", ORG_ID.toString(),
            "actionRequiredItems", 1,
            "occurredAt", FIXED_NOW.toString());
    return wrapEnvelope(eventId, "REFUND_BATCH_ACTION_REQUIRED", "booking-service", payload);
  }

  private String buildCompletedEnvelope(UUID eventId) throws Exception {
    Map<String, Object> payload =
        Map.ofEntries(
            Map.entry("refundBatchId", REFUND_BATCH_ID.toString()),
            Map.entry("refundRequestId", REFUND_REQUEST_ID.toString()),
            Map.entry("catalogEventId", EVENT_ID.toString()),
            Map.entry("orgId", ORG_ID.toString()),
            Map.entry("sessionIds", List.of(SESSION_ID.toString())),
            Map.entry("reasonType", "SESSION_CANCELLED"),
            Map.entry("totalItems", 10),
            Map.entry("succeededItems", 10),
            Map.entry("totalTargetRefundAmount", 5_000_000L),
            Map.entry("totalAdditionalRefundAmount", 5_000_000L),
            Map.entry("currency", "VND"),
            Map.entry("completedAt", FIXED_NOW.toString()));
    return wrapEnvelope(eventId, "REFUND_BATCH_COMPLETED", "booking-service", payload);
  }

  private String buildRefundApprovedEnvelope(UUID eventId) throws Exception {
    Map<String, Object> payload =
        Map.of(
            "refundRequestId", REFUND_REQUEST_ID.toString(),
            "catalogEventId", EVENT_ID.toString(),
            "orgId", ORG_ID.toString(),
            "sessionIds", List.of(SESSION_ID.toString()),
            "reasonType", "SESSION_CANCELLED",
            "feeConfigVersion", "finance-v1",
            "approvedBy", UUID.randomUUID().toString(),
            "approvedAt", FIXED_NOW.toString());
    return wrapEnvelope(eventId, "ORGANIZER_REFUND_APPROVED", "catalog-service", payload);
  }

  private String wrapEnvelope(
      UUID eventId, String eventType, String producer, Map<String, Object> payload)
      throws Exception {
    JsonNode payloadNode = objectMapper.valueToTree(payload);
    EventEnvelope envelope =
        new EventEnvelope(eventId, eventType, 1, FIXED_NOW, producer, null, null, payloadNode);
    return objectMapper.writeValueAsString(envelope);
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
      try {
        handler.accept(envelope);
        return true;
      } catch (RuntimeException ex) {
        processed.remove(key);
        throw ex;
      }
    }

    @Override
    public boolean markProcessed(String consumer, UUID eventId, String eventType) {
      return processed.add(consumer + ":" + eventId);
    }
  }
}
