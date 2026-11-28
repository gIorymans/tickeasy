package com.tickeasy.booking.event.consumer;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.tickeasy.booking.grpc.PaymentSessionAdapter;
import com.tickeasy.booking.model.dto.payment.RefundFailedPayload;
import com.tickeasy.booking.model.dto.payment.RefundRetryScheduledPayload;
import com.tickeasy.booking.model.dto.payment.RefundStatusUnknownPayload;
import com.tickeasy.booking.model.dto.payment.RefundSucceededPayload;
import com.tickeasy.booking.model.dto.payment.RefundSupersededPayload;
import com.tickeasy.booking.service.OrderPaymentService;
import com.tickeasy.booking.service.RefundBatchService;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.outbox.InboxService;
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

class PaymentEventsConsumerTest {

  private static final UUID ORDER_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID REFUND_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID PAYMENT_TX_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final UUID ORG_ID = UUID.fromString("44444444-4444-4444-8444-444444444444");
  private static final UUID SESSION_ID = UUID.fromString("55555555-5555-4555-8555-555555555555");
  private static final UUID REQUEST_ID = UUID.fromString("66666666-6666-4666-8666-666666666666");
  private static final Instant NOW = Instant.parse("2026-12-01T12:00:00Z");

  private ObjectMapper objectMapper;
  private RefundBatchService refundBatchService;
  private PaymentEventsConsumer consumer;

  @BeforeEach
  void setUp() {
    objectMapper = JsonMapper.builder().addModule(new JavaTimeModule()).build();
    Validator validator = Validation.buildDefaultValidatorFactory().getValidator();
    InboxService inboxService = new InMemoryInboxService();
    OrderPaymentService orderPaymentService = mock(OrderPaymentService.class);
    PaymentSessionAdapter paymentSessionAdapter = mock(PaymentSessionAdapter.class);
    refundBatchService = mock(RefundBatchService.class);
    consumer =
        new PaymentEventsConsumer(
            objectMapper,
            inboxService,
            validator,
            orderPaymentService,
            paymentSessionAdapter,
            refundBatchService);
  }

  @Test
  void routesAllFiveRefundEventsThroughInboxOnce() throws Exception {
    Map<String, Object> succeeded = new HashMap<>();
    succeeded.put("refundId", REFUND_ID.toString());
    succeeded.put("paymentTransactionId", PAYMENT_TX_ID.toString());
    succeeded.put("orderId", ORDER_ID.toString());
    succeeded.put("orgId", ORG_ID.toString());
    succeeded.put("sessionId", SESSION_ID.toString());
    succeeded.put("sourceType", "BUYER_CANCELLATION");
    succeeded.put("reasonType", "BUYER_CANCELLED");
    succeeded.put("provider", "MOMO");
    succeeded.put("refundAmount", 700_000L);
    succeeded.put("gatewayFeeAmount", 7_000L);
    succeeded.put("feeConfigVersion", "finance-v1");
    succeeded.put("currency", "VND");
    succeeded.put("completedAt", NOW.toString());
    String succeededJson = envelopeJson(UUID.randomUUID(), "REFUND_SUCCEEDED", 1, succeeded);
    consumer.onPaymentEvent(succeededJson);
    consumer.onPaymentEvent(succeededJson);
    verify(refundBatchService, times(1))
        .handleRefundSucceeded(any(RefundSucceededPayload.class), any());

    consumer.onPaymentEvent(
        envelopeJson(
            UUID.randomUUID(),
            "REFUND_FAILED",
            1,
            Map.of(
                "refundId",
                REFUND_ID.toString(),
                "paymentTransactionId",
                PAYMENT_TX_ID.toString(),
                "orderId",
                ORDER_ID.toString(),
                "sourceType",
                "ORGANIZER_REFUND",
                "reasonType",
                "SESSION_CANCELLED",
                "attemptCount",
                5,
                "errorCode",
                "PROVIDER_REJECTED",
                "errorMessage",
                "Declined",
                "failedAt",
                NOW.toString())));
    verify(refundBatchService).handleRefundFailed(any(RefundFailedPayload.class), any());

    consumer.onPaymentEvent(
        envelopeJson(
            UUID.randomUUID(),
            "REFUND_RETRY_SCHEDULED",
            1,
            Map.of(
                "refundId",
                REFUND_ID.toString(),
                "paymentTransactionId",
                PAYMENT_TX_ID.toString(),
                "orderId",
                ORDER_ID.toString(),
                "sourceType",
                "ORGANIZER_REFUND",
                "attemptCount",
                1,
                "nextRetryAt",
                NOW.plusSeconds(60).toString(),
                "errorCode",
                "TIMEOUT",
                "errorMessage",
                "Retry scheduled")));
    verify(refundBatchService)
        .handleRefundRetryScheduled(any(RefundRetryScheduledPayload.class), any());

    consumer.onPaymentEvent(
        envelopeJson(
            UUID.randomUUID(),
            "REFUND_STATUS_UNKNOWN",
            1,
            Map.of(
                "refundId",
                REFUND_ID.toString(),
                "paymentTransactionId",
                PAYMENT_TX_ID.toString(),
                "orderId",
                ORDER_ID.toString(),
                "sourceType",
                "ORGANIZER_REFUND",
                "attemptCount",
                2,
                "nextQueryAt",
                NOW.plusSeconds(120).toString(),
                "providerStatus",
                "UNKNOWN",
                "errorMessage",
                "Querying provider")));
    verify(refundBatchService)
        .handleRefundStatusUnknown(any(RefundStatusUnknownPayload.class), any());

    consumer.onPaymentEvent(
        envelopeJson(
            UUID.randomUUID(),
            "REFUND_SUPERSEDED",
            1,
            Map.of(
                "refundId",
                REFUND_ID.toString(),
                "orderId",
                ORDER_ID.toString(),
                "supersededByRefundId",
                UUID.randomUUID().toString(),
                "refundRequestId",
                REQUEST_ID.toString(),
                "supersededAt",
                NOW.toString())));
    verify(refundBatchService).handleRefundSuperseded(any(RefundSupersededPayload.class), any());
  }

  @Test
  void rejectsUnsupportedVersion() throws Exception {
    String bad =
        envelopeJson(
            UUID.randomUUID(),
            "REFUND_FAILED",
            2,
            Map.of(
                "refundId",
                REFUND_ID.toString(),
                "paymentTransactionId",
                PAYMENT_TX_ID.toString(),
                "orderId",
                ORDER_ID.toString(),
                "sourceType",
                "BUYER_CANCELLATION",
                "reasonType",
                "BUYER_CANCELLED",
                "attemptCount",
                1,
                "errorCode",
                "ERR",
                "errorMessage",
                "Msg",
                "failedAt",
                NOW.toString()));
    assertThatThrownBy(() -> consumer.onPaymentEvent(bad))
        .isInstanceOf(IllegalArgumentException.class);
  }

  private String envelopeJson(UUID eventId, String eventType, int version, Map<String, Object> body)
      throws Exception {
    EventEnvelope envelope =
        new EventEnvelope(
            eventId,
            eventType,
            version,
            NOW,
            "payment-service",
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
