package com.tickeasy.payment.event.consumer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.outbox.InboxService;
import com.tickeasy.payment.model.dto.event.OrderRefundRequestedPayload;
import com.tickeasy.payment.service.PaymentRefundService;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Consumer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class OrderRefundEventsConsumerTest {

  private static final UUID ORDER_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID EVENT_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID ORG_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final UUID SESSION_ID = UUID.fromString("44444444-4444-4444-8444-444444444444");
  private static final UUID BUYER_ID = UUID.fromString("55555555-5555-4555-8555-555555555555");
  private static final UUID TX_ID = UUID.fromString("66666666-6666-4666-8666-666666666666");
  private static final UUID CANCELLATION_ID =
      UUID.fromString("77777777-7777-4777-8777-777777777777");
  private static final UUID REQUEST_ID = UUID.fromString("88888888-8888-4888-8888-888888888888");
  private static final UUID BATCH_ID = UUID.fromString("99999999-9999-4999-8999-999999999999");
  private static final Instant NOW = Instant.parse("2026-12-01T12:00:00Z");

  private ObjectMapper objectMapper;
  private PaymentRefundService paymentRefundService;
  private OrderRefundEventsConsumer consumer;

  @BeforeEach
  void setUp() {
    objectMapper = JsonMapper.builder().addModule(new JavaTimeModule()).build();
    Validator validator = Validation.buildDefaultValidatorFactory().getValidator();
    InboxService inboxService = new InMemoryInboxService();
    paymentRefundService = mock(PaymentRefundService.class);
    consumer =
        new OrderRefundEventsConsumer(objectMapper, inboxService, validator, paymentRefundService);
  }

  @Test
  void deduplicatesByEventIdAndExecutesBuyerAndOrganizerRefunds() throws Exception {
    UUID buyerRefundId = UUID.randomUUID();
    UUID orgRefundId = UUID.randomUUID();
    when(paymentRefundService.prepareRefundRequest(any(), any()))
        .thenReturn(buyerRefundId)
        .thenReturn(orgRefundId);

    UUID buyerEnvelopeId = UUID.randomUUID();
    String buyerJson =
        envelopeJson(buyerEnvelopeId, "ORDER_REFUND_REQUESTED", 1, "corr-buyer", buyerPayloadMap());
    consumer.onOrderEvent(buyerJson);
    consumer.onOrderEvent(buyerJson);

    ArgumentCaptor<OrderRefundRequestedPayload> payloadCaptor =
        ArgumentCaptor.forClass(OrderRefundRequestedPayload.class);
    verify(paymentRefundService, times(1)).prepareRefundRequest(payloadCaptor.capture(), any());
    OrderRefundRequestedPayload capturedBuyer = payloadCaptor.getValue();
    assertThat(capturedBuyer.orderId()).isEqualTo(ORDER_ID.toString());
    assertThat(capturedBuyer.sourceType()).isEqualTo("BUYER_CANCELLATION");
    assertThat(capturedBuyer.refundAmount()).isEqualTo(700_000L);
    assertThat(capturedBuyer.idempotencyKey()).isEqualTo("buyer-cancel:" + CANCELLATION_ID);
    verify(paymentRefundService, times(1))
        .executeRefundAttempt(buyerRefundId, "corr-buyer", buyerEnvelopeId.toString());

    UUID orgEnvelopeId = UUID.randomUUID();
    String orgJson =
        envelopeJson(orgEnvelopeId, "ORDER_REFUND_REQUESTED", 1, "corr-org", organizerPayloadMap());
    consumer.onOrderEvent(orgJson);

    verify(paymentRefundService, times(2)).prepareRefundRequest(payloadCaptor.capture(), any());
    OrderRefundRequestedPayload capturedOrg = payloadCaptor.getAllValues().get(2);
    assertThat(capturedOrg.sourceType()).isEqualTo("ORGANIZER_REFUND");
    assertThat(capturedOrg.refundAmount()).isEqualTo(300_000L);
    assertThat(capturedOrg.idempotencyKey()).isEqualTo(REQUEST_ID + ":" + ORDER_ID);
    verify(paymentRefundService, times(1))
        .executeRefundAttempt(orgRefundId, "corr-org", orgEnvelopeId.toString());
  }

  @Test
  void skipsExecuteRefundAttemptWhenPrepareReturnsNull() throws Exception {
    when(paymentRefundService.prepareRefundRequest(any(), any())).thenReturn(null);

    String json =
        envelopeJson(UUID.randomUUID(), "ORDER_REFUND_REQUESTED", 1, "corr-1", buyerPayloadMap());
    consumer.onOrderEvent(json);

    verify(paymentRefundService).prepareRefundRequest(any(), any());
    verify(paymentRefundService, never()).executeRefundAttempt(any(), any(), any());
  }

  @Test
  void ignoresUnrelatedOrderEvents() throws Exception {
    String json =
        envelopeJson(
            UUID.randomUUID(), "ORDER_PAID", 1, "corr-1", Map.of("orderId", ORDER_ID.toString()));
    consumer.onOrderEvent(json);
    verifyNoInteractions(paymentRefundService);
  }

  @Test
  void rejectsUnsupportedVersionAndInvalidPayloads() throws Exception {
    String wrongVersion =
        envelopeJson(UUID.randomUUID(), "ORDER_REFUND_REQUESTED", 2, "corr-1", buyerPayloadMap());
    assertThatThrownBy(() -> consumer.onOrderEvent(wrongVersion))
        .isInstanceOf(IllegalArgumentException.class);

    Map<String, Object> missingCancellationId = buyerPayloadMap();
    missingCancellationId.remove("orderCancellationId");
    String missingCancelJson =
        envelopeJson(
            UUID.randomUUID(), "ORDER_REFUND_REQUESTED", 1, "corr-1", missingCancellationId);
    assertThatThrownBy(() -> consumer.onOrderEvent(missingCancelJson))
        .isInstanceOf(IllegalArgumentException.class);

    Map<String, Object> missingBatchId = organizerPayloadMap();
    missingBatchId.remove("refundBatchId");
    String missingBatchJson =
        envelopeJson(UUID.randomUUID(), "ORDER_REFUND_REQUESTED", 1, "corr-1", missingBatchId);
    assertThatThrownBy(() -> consumer.onOrderEvent(missingBatchJson))
        .isInstanceOf(IllegalArgumentException.class);

    Map<String, Object> badAmount = buyerPayloadMap();
    badAmount.put("refundAmount", 0);
    String badAmountJson =
        envelopeJson(UUID.randomUUID(), "ORDER_REFUND_REQUESTED", 1, "corr-1", badAmount);
    assertThatThrownBy(() -> consumer.onOrderEvent(badAmountJson))
        .isInstanceOf(IllegalArgumentException.class);

    verifyNoInteractions(paymentRefundService);
  }

  private Map<String, Object> buyerPayloadMap() {
    Map<String, Object> map = new HashMap<>();
    map.put("orderId", ORDER_ID.toString());
    map.put("catalogEventId", EVENT_ID.toString());
    map.put("orgId", ORG_ID.toString());
    map.put("sessionId", SESSION_ID.toString());
    map.put("buyerAccountId", BUYER_ID.toString());
    map.put("paymentTransactionId", TX_ID.toString());
    map.put("orderCancellationId", CANCELLATION_ID.toString());
    map.put("sourceType", "BUYER_CANCELLATION");
    map.put("reasonType", "BUYER_CANCELLED");
    map.put("refundAmount", 700_000L);
    map.put("currency", "VND");
    map.put("idempotencyKey", "buyer-cancel:" + CANCELLATION_ID);
    map.put("feeConfigVersion", "finance-v1");
    map.put("requestedAt", NOW.toString());
    return map;
  }

  private Map<String, Object> organizerPayloadMap() {
    Map<String, Object> map = new HashMap<>();
    map.put("orderId", ORDER_ID.toString());
    map.put("catalogEventId", EVENT_ID.toString());
    map.put("orgId", ORG_ID.toString());
    map.put("sessionId", SESSION_ID.toString());
    map.put("buyerAccountId", BUYER_ID.toString());
    map.put("paymentTransactionId", TX_ID.toString());
    map.put("refundRequestId", REQUEST_ID.toString());
    map.put("refundBatchId", BATCH_ID.toString());
    map.put("sourceType", "ORGANIZER_REFUND");
    map.put("reasonType", "SESSION_CANCELLED");
    map.put("refundAmount", 300_000L);
    map.put("currency", "VND");
    map.put("idempotencyKey", REQUEST_ID + ":" + ORDER_ID);
    map.put("feeConfigVersion", "finance-v1");
    map.put("requestedAt", NOW.toString());
    return map;
  }

  private String envelopeJson(
      UUID eventId, String eventType, int version, String correlationId, Map<String, Object> body)
      throws Exception {
    EventEnvelope envelope =
        new EventEnvelope(
            eventId,
            eventType,
            version,
            NOW,
            "booking-service",
            correlationId,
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
