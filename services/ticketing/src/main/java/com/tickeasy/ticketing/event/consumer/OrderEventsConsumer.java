package com.tickeasy.ticketing.event.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.InboxService;
import com.tickeasy.ticketing.model.dto.event.OrderCancelledEventPayload;
import com.tickeasy.ticketing.model.dto.event.OrderPaidPayload;
import com.tickeasy.ticketing.model.dto.event.OrganizerOrderRefundCompletedEventPayload;
import com.tickeasy.ticketing.service.TicketCancellationService;
import com.tickeasy.ticketing.service.TicketIssuanceService;
import com.tickeasy.ticketing.service.impl.TicketCancellationServiceImpl;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class OrderEventsConsumer {

  public static final String EVENT_TYPE_ORDER_PAID = "ORDER_PAID";
  public static final String EVENT_TYPE_ORDER_CANCELLED = "ORDER_CANCELLED";
  public static final String EVENT_TYPE_ORGANIZER_ORDER_REFUND_COMPLETED =
      "ORGANIZER_ORDER_REFUND_COMPLETED";

  private static final String CONSUMER_NAME = "ticketing.order-events";
  private static final int SUPPORTED_VERSION = 1;

  private final ObjectMapper objectMapper;
  private final InboxService inboxService;
  private final Validator validator;
  private final TicketIssuanceService ticketIssuanceService;
  private final TicketCancellationService ticketCancellationService;

  @KafkaListener(
      topics = KafkaTopics.ORDER_TOPIC,
      groupId = "${spring.kafka.consumer.group-id:ticketing-service}")
  public void onOrderEvent(String message) throws JsonProcessingException {
    EventEnvelope envelope = objectMapper.readValue(message, EventEnvelope.class);
    String eventType = envelope.eventType();
    boolean orderPaid = EVENT_TYPE_ORDER_PAID.equals(eventType);
    boolean orderCancelled = EVENT_TYPE_ORDER_CANCELLED.equals(eventType);
    boolean organizerRefundCompleted =
        EVENT_TYPE_ORGANIZER_ORDER_REFUND_COMPLETED.equals(eventType);
    if (!orderPaid && !orderCancelled && !organizerRefundCompleted) {
      log.debug("Skipping unsupported order event type: {}", eventType);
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
    if (orderPaid) {
      inboxService.processOnce(CONSUMER_NAME, envelope, this::handleOrderPaid);
      return;
    }
    if (orderCancelled) {
      inboxService.processOnce(CONSUMER_NAME, envelope, this::handleOrderCancelled);
      return;
    }
    inboxService.processOnce(CONSUMER_NAME, envelope, this::handleOrganizerOrderRefundCompleted);
  }

  private void handleOrderPaid(EventEnvelope envelope) {
    OrderPaidPayload payload = readPayload(envelope, OrderPaidPayload.class);
    log.info(
        "Processing ORDER_PAID of order {}, event_id: {}", payload.orderId(), envelope.eventId());
    ticketIssuanceService.issueTickets(payload, envelope.eventId(), envelope.correlationId());
  }

  private void handleOrderCancelled(EventEnvelope envelope) {
    OrderCancelledEventPayload payload = readPayload(envelope, OrderCancelledEventPayload.class);
    if (!Boolean.TRUE.equals(payload.wasPaid())) {
      log.debug(
          "Skipping ORDER_CANCELLED {} for unpaid order {}", envelope.eventId(), payload.orderId());
      return;
    }
    log.info(
        "Voiding tickets for cancelled paid order {}, event_id: {}",
        payload.orderId(),
        envelope.eventId());
    ticketCancellationService.voidOrderTickets(UUID.fromString(payload.orderId()));
  }

  private void handleOrganizerOrderRefundCompleted(EventEnvelope envelope) {
    OrganizerOrderRefundCompletedEventPayload payload =
        readPayload(envelope, OrganizerOrderRefundCompletedEventPayload.class);
    UUID orderId = UUID.fromString(payload.orderId());
    if (!TicketCancellationServiceImpl.isCancellationReason(payload.reasonType())) {
      int restored = ticketCancellationService.revertOrderCancellation(orderId, envelope.eventId());
      log.info(
          "Keeping tickets intact for {} refund on order {} ({} pending restored), event_id: {}",
          payload.reasonType(),
          payload.orderId(),
          restored,
          envelope.eventId());
      return;
    }
    log.info(
        "Voiding unused tickets for organizer refund completed on order {}, event_id: {}",
        payload.orderId(),
        envelope.eventId());
    ticketCancellationService.voidOrderTickets(orderId);
  }

  private <T> T readPayload(EventEnvelope envelope, Class<T> type) {
    if (envelope.payload() == null || envelope.payload().isNull()) {
      throw new IllegalArgumentException(
          envelope.eventType() + " " + envelope.eventId() + " has no payload");
    }
    T payload;
    try {
      payload = objectMapper.treeToValue(envelope.payload(), type);
    } catch (JsonProcessingException e) {
      throw new IllegalArgumentException(
          envelope.eventType() + " " + envelope.eventId() + " payload is not readable", e);
    }
    Set<ConstraintViolation<T>> violations = validator.validate(payload);
    if (!violations.isEmpty()) {
      ConstraintViolation<T> first = violations.iterator().next();
      throw new IllegalArgumentException(
          envelope.eventType()
              + " "
              + envelope.eventId()
              + " payload is invalid at "
              + first.getPropertyPath()
              + " ("
              + violations.size()
              + " violations)");
    }
    return payload;
  }
}
