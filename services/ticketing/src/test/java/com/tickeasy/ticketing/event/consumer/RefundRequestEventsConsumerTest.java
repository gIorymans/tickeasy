package com.tickeasy.ticketing.event.consumer;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.outbox.InboxService;
import com.tickeasy.ticketing.service.TicketCancellationService;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Consumer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class RefundRequestEventsConsumerTest {

  private static final UUID REQUEST_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID EVENT_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID SESSION_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");

  private ObjectMapper objectMapper;
  private TicketCancellationService ticketCancellationService;
  private RefundRequestEventsConsumer consumer;

  @BeforeEach
  void setUp() {
    objectMapper = JsonMapper.builder().addModule(new JavaTimeModule()).build();
    Validator validator = Validation.buildDefaultValidatorFactory().getValidator();
    InboxService inboxService = new InMemoryInboxService();
    ticketCancellationService = mock(TicketCancellationService.class);
    consumer =
        new RefundRequestEventsConsumer(
            objectMapper, inboxService, validator, ticketCancellationService);
  }

  @Test
  void organizerRefundApprovedRoutesOnceViaInbox() throws Exception {
    String json =
        envelopeJson(
            UUID.randomUUID(),
            "ORGANIZER_REFUND_APPROVED",
            1,
            Map.of(
                "refundRequestId",
                REQUEST_ID.toString(),
                "catalogEventId",
                EVENT_ID.toString(),
                "sessionIds",
                List.of(SESSION_ID.toString()),
                "reasonType",
                "EVENT_CANCELLED"));

    consumer.onRefundRequestEvent(json);
    consumer.onRefundRequestEvent(json);

    verify(ticketCancellationService, times(1))
        .voidUnusedTicketsForCancelledSessions(EVENT_ID, List.of(SESSION_ID), "EVENT_CANCELLED");
  }

  @Test
  void rejectsUnsupportedVersion() throws Exception {
    String badVersion =
        envelopeJson(
            UUID.randomUUID(),
            "ORGANIZER_REFUND_APPROVED",
            2,
            Map.of(
                "refundRequestId",
                REQUEST_ID.toString(),
                "catalogEventId",
                EVENT_ID.toString(),
                "sessionIds",
                List.of(SESSION_ID.toString()),
                "reasonType",
                "EVENT_CANCELLED"));

    assertThatThrownBy(() -> consumer.onRefundRequestEvent(badVersion))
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
            "catalog-service",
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
