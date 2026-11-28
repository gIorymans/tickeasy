package com.tickeasy.analytics.event.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.analytics.event.producer.SettlementOutboxPublisher;
import com.tickeasy.analytics.model.dto.event.RefundBatchActionRequiredPayload;
import com.tickeasy.analytics.model.dto.event.RefundBatchCompletedPayload;
import com.tickeasy.analytics.model.dto.event.RefundBatchPreparedPayload;
import com.tickeasy.analytics.model.entity.Settlement;
import com.tickeasy.analytics.model.entity.SettlementHold;
import com.tickeasy.analytics.repository.SettlementHoldRepository;
import com.tickeasy.analytics.repository.SettlementPayoutRepository;
import com.tickeasy.analytics.repository.SettlementRepository;
import com.tickeasy.analytics.service.SettlementCalculationService;
import com.tickeasy.analytics.service.SettlementHoldService;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.outbox.InboxService;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class RefundBatchEventsConsumer {

  public static final String EVENT_TYPE_REFUND_BATCH_PREPARED = "REFUND_BATCH_PREPARED";
  public static final String EVENT_TYPE_REFUND_BATCH_ACTION_REQUIRED =
      "REFUND_BATCH_ACTION_REQUIRED";
  public static final String EVENT_TYPE_REFUND_BATCH_COMPLETED = "REFUND_BATCH_COMPLETED";

  private static final String CONSUMER_NAME = "analytics.refund-batch-events";
  private static final int SUPPORTED_VERSION = 1;

  private final ObjectMapper objectMapper;
  private final InboxService inboxService;
  private final EnvelopePayloadReader payloadReader;
  private final SettlementRepository settlementRepository;
  private final SettlementHoldRepository holdRepository;
  private final SettlementPayoutRepository payoutRepository;
  private final SettlementHoldService settlementHoldService;
  private final SettlementOutboxPublisher outboxPublisher;
  private final SettlementCalculationService settlementCalculationService;

  @KafkaListener(
      topics = KafkaTopics.ORDER_TOPIC,
      groupId =
          "${tickeasy.analytics.kafka.refund-batch-group-id:"
              + "${spring.kafka.consumer.group-id:analytics-service}-refund-batches}")
  public void onOrderEvent(String message) throws JsonProcessingException {
    EventEnvelope envelope = objectMapper.readValue(message, EventEnvelope.class);
    String eventType = envelope.eventType();
    boolean prepared = EVENT_TYPE_REFUND_BATCH_PREPARED.equals(eventType);
    boolean actionRequired = EVENT_TYPE_REFUND_BATCH_ACTION_REQUIRED.equals(eventType);
    boolean completed = EVENT_TYPE_REFUND_BATCH_COMPLETED.equals(eventType);
    if (!prepared && !actionRequired && !completed) {
      return;
    }
    if (envelope.eventVersion() != SUPPORTED_VERSION) {
      throw new IllegalArgumentException(
          "Unsupported "
              + eventType
              + " version "
              + envelope.eventVersion()
              + " for event "
              + envelope.eventId());
    }
    if (prepared) {
      inboxService.processOnce(CONSUMER_NAME, envelope, this::handlePrepared);
      return;
    }
    if (actionRequired) {
      inboxService.processOnce(CONSUMER_NAME, envelope, this::handleActionRequired);
      return;
    }
    AtomicReference<RefundBatchCompletedPayload> completedPayloadRef = new AtomicReference<>();
    AtomicBoolean recalculatedInTx = new AtomicBoolean(false);
    boolean processed =
        inboxService.processOnce(
            CONSUMER_NAME,
            envelope,
            env -> {
              RefundBatchCompletedPayload payload =
                  payloadReader.readAndValidate(env, RefundBatchCompletedPayload.class);
              completedPayloadRef.set(payload);
              SettlementHoldService.ReleasedHold released =
                  settlementHoldService.releaseRefundHold(
                      UUID.fromString(payload.refundRequestId()));
              if (released.released()) {
                settlementCalculationService.calculateForEvent(
                    UUID.fromString(payload.catalogEventId()), null);
                recalculatedInTx.set(true);
              }
            });
    if (processed && completedPayloadRef.get() != null && !recalculatedInTx.get()) {
      RefundBatchCompletedPayload payload = completedPayloadRef.get();
      UUID eventId = UUID.fromString(payload.catalogEventId());
      try {
        settlementCalculationService.tryCalculateIfEligible(eventId);
      } catch (BusinessException ex) {
        log.warn(
            "Deferred settlement calculation after REFUND_BATCH_COMPLETED {} for event {}: {}",
            payload.refundBatchId(),
            eventId,
            ex.getErrorCode());
      }
    }
  }

  private void handlePrepared(EventEnvelope envelope) {
    RefundBatchPreparedPayload payload =
        payloadReader.readAndValidate(envelope, RefundBatchPreparedPayload.class);
    UUID eventId = UUID.fromString(payload.catalogEventId());
    UUID orgId = UUID.fromString(payload.orgId());
    UUID refundRequestId = UUID.fromString(payload.refundRequestId());
    UUID refundBatchId = UUID.fromString(payload.refundBatchId());

    Optional<Settlement> found = settlementRepository.findByEventIdForUpdate(eventId);
    if (found.isEmpty()) {
      outboxPublisher.publishRefundFundingAvailable(
          refundBatchId, refundRequestId, eventId, orgId, null, envelope.eventId().toString());
      return;
    }

    Settlement settlement = found.get();
    long paidAmount = payoutRepository.sumAmountBySettlementId(settlement.getId());
    boolean holdActive =
        holdRepository.existsBySettlementIdAndReasonTypeAndReferenceIdAndStatus(
            settlement.getId(),
            SettlementHold.ReasonType.REFUND_REQUEST,
            refundRequestId,
            SettlementHold.Status.ACTIVE);
    if (paidAmount > 0L || !holdActive) {
      log.warn(
          "Rejected funding confirmation for refund batch {} on settlement {} (paidAmount={}, holdActive={})",
          refundBatchId,
          settlement.getId(),
          paidAmount,
          holdActive);
      return;
    }

    outboxPublisher.publishRefundFundingAvailable(
        refundBatchId,
        refundRequestId,
        eventId,
        orgId,
        settlement.getId(),
        envelope.eventId().toString());
  }

  private void handleActionRequired(EventEnvelope envelope) {
    RefundBatchActionRequiredPayload payload =
        payloadReader.readAndValidate(envelope, RefundBatchActionRequiredPayload.class);
    UUID eventId = UUID.fromString(payload.catalogEventId());
    UUID orgId = UUID.fromString(payload.orgId());
    UUID refundRequestId = UUID.fromString(payload.refundRequestId());

    Optional<Settlement> found = settlementRepository.findByEventIdForUpdate(eventId);
    if (found.isEmpty()) {
      return;
    }
    Settlement settlement = found.get();
    boolean alreadyHeld =
        holdRepository.existsBySettlementIdAndReasonTypeAndReferenceIdAndStatus(
            settlement.getId(),
            SettlementHold.ReasonType.REFUND_REQUEST,
            refundRequestId,
            SettlementHold.Status.ACTIVE);
    if (!alreadyHeld && payoutRepository.sumAmountBySettlementId(settlement.getId()) == 0L) {
      settlementHoldService.placeRefundHold(orgId, eventId, refundRequestId);
    }
  }
}
