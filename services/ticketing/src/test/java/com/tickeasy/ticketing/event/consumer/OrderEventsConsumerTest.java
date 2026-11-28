package com.tickeasy.ticketing.event.consumer;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.outbox.InboxService;
import com.tickeasy.ticketing.service.TicketCancellationService;
import com.tickeasy.ticketing.service.TicketIssuanceService;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import java.time.Instant;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Consumer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class OrderEventsConsumerTest {

  private static final UUID ORDER_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");

  private ObjectMapper objectMapper;
  private TicketCancellationService ticketCancellationService;
  private OrderEventsConsumer consumer;

  @BeforeEach
  void setUp() {
    objectMapper = JsonMapper.builder().addModule(new JavaTimeModule()).build();
    Validator validator = Validation.buildDefaultValidatorFactory().getValidator();
    InboxService inboxService = new InMemoryInboxService();
    TicketIssuanceService ticketIssuanceService = mock(TicketIssuanceService.class);
    ticketCancellationService = mock(TicketCancellationService.class);
    consumer =
        new OrderEventsConsumer(
            objectMapper,
            inboxService,
            validator,
            ticketIssuanceService,
            ticketCancellationService);
  }

  @Test
  void orderCancelledVoidsOnlyWhenWasPaidAndIsIdempotent() throws Exception {
    String paidJson =
        envelopeJson(
            UUID.randomUUID(),
            "ORDER_CANCELLED",
            1,
            Map.of(
                "orderId",
                ORDER_ID.toString(),
                "wasPaid",
                true,
                "cancellationReasonType",
                "BUYER_CANCELLED"));
    consumer.onOrderEvent(paidJson);
    consumer.onOrderEvent(paidJson);
    verify(ticketCancellationService, times(1)).voidOrderTickets(ORDER_ID);

    UUID unpaidOrderId = UUID.randomUUID();
    String unpaidJson =
        envelopeJson(
            UUID.randomUUID(),
            "ORDER_CANCELLED",
            1,
            Map.of(
                "orderId",
                unpaidOrderId.toString(),
                "wasPaid",
                false,
                "cancellationReasonType",
                "PAYMENT_EXPIRED"));
    consumer.onOrderEvent(unpaidJson);
    verify(ticketCancellationService, never()).voidOrderTickets(unpaidOrderId);
  }

  @Test
  void organizerOrderRefundCompletedVoidsCancellationReasonsAndSkipsCompensation()
      throws Exception {
    String cancelledSessionJson =
        envelopeJson(
            UUID.randomUUID(),
            "ORGANIZER_ORDER_REFUND_COMPLETED",
            1,
            Map.of("orderId", ORDER_ID.toString(), "reasonType", "SESSION_CANCELLED"));
    consumer.onOrderEvent(cancelledSessionJson);
    verify(ticketCancellationService).voidOrderTickets(ORDER_ID);

    UUID compensationOrderId = UUID.randomUUID();
    String compensationJson =
        envelopeJson(
            UUID.randomUUID(),
            "ORGANIZER_ORDER_REFUND_COMPLETED",
            1,
            Map.of(
                "orderId", compensationOrderId.toString(), "reasonType", "ORGANIZER_COMPENSATION"));
    consumer.onOrderEvent(compensationJson);
    verify(ticketCancellationService, never()).voidOrderTickets(compensationOrderId);
    verify(ticketCancellationService).revertOrderCancellation(eq(compensationOrderId), any());
  }

  @Test
  void rejectsUnsupportedVersion() throws Exception {
    String badVersion =
        envelopeJson(
            UUID.randomUUID(),
            "ORDER_CANCELLED",
            2,
            Map.of("orderId", ORDER_ID.toString(), "wasPaid", true));
    assertThatThrownBy(() -> consumer.onOrderEvent(badVersion))
        .isInstanceOf(IllegalArgumentException.class);
  }

  private String envelopeJson(UUID eventId, String eventType, int version, Map<String, Object> body)
      throws Exception {
    EventEnvelope envelope =
        new EventEnvelope(
            eventId,
            eventType,
            version,
            Instant.now(),
            "booking-service",
            null,
            null,
            objectMapper.valueToTree(body));
    return objectMapper.writeValueAsString(envelope);
  }

  private static final class InMemoryInboxService implements InboxService {
    private final Set<String> seen = new HashSet<>();

    @Override
    public boolean processOnce(
        String consumer, EventEnvelope envelope, Consumer<EventEnvelope> handler) {
      if (!seen.add(consumer + ":" + envelope.eventId())) {
        return false;
      }
      handler.accept(envelope);
      return true;
    }

    @Override
    public boolean markProcessed(String consumer, UUID eventId, String eventType) {
      return seen.add(consumer + ":" + eventId);
    }
  }
}
