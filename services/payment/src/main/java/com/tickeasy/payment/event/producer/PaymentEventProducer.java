package com.tickeasy.payment.event.producer;

import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.payment.model.dto.event.PaymentFailedPayload;
import com.tickeasy.payment.model.dto.event.PaymentSucceededPayload;
import com.tickeasy.payment.model.entity.PaymentTransaction;
import java.time.Instant;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/**
 * Writes PAYMENT_SUCCEEDED and PAYMENT_FAILED to the outbox in the caller's transaction, so the
 * event commits atomically with the status change. Kafka key is the order id, as the contract
 * requires; that is why the order id is the aggregate id.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class PaymentEventProducer {

  public static final String EVENT_TYPE_PAYMENT_SUCCEEDED = "PAYMENT_SUCCEEDED";
  public static final String EVENT_TYPE_PAYMENT_FAILED = "PAYMENT_FAILED";

  private static final String AGGREGATE_TYPE = "ORDER";
  private static final int EVENT_VERSION = 1;

  private final OutboxWriter outboxWriter;

  public UUID publishSucceeded(PaymentTransaction transaction) {
    PaymentSucceededPayload payload =
        new PaymentSucceededPayload(
            transaction.getId(),
            transaction.getOrderId(),
            transaction.getBuyerAccountId(),
            transaction.getProvider().name(),
            transaction.getProviderTransId(),
            transaction.getAmount(),
            transaction.getGatewayFeeRateBp(),
            transaction.getGatewayFeeAmount(),
            transaction.getFeeConfigVersion(),
            transaction.getCurrency(),
            transaction.getPaidAt());
    return write(transaction, EVENT_TYPE_PAYMENT_SUCCEEDED, payload);
  }

  public UUID publishFailed(
      PaymentTransaction transaction, String providerResultCode, Instant failedAt) {
    PaymentFailedPayload payload =
        new PaymentFailedPayload(
            transaction.getId(),
            transaction.getOrderId(),
            transaction.getBuyerAccountId(),
            transaction.getProvider().name(),
            transaction.getStatus().name(),
            transaction.getProviderTransId(),
            providerResultCode,
            transaction.getFailureReason(),
            transaction.getAmount(),
            transaction.getCurrency(),
            failedAt);
    return write(transaction, EVENT_TYPE_PAYMENT_FAILED, payload);
  }

  private UUID write(PaymentTransaction transaction, String eventType, Object payload) {
    OutboxMessage message =
        OutboxMessage.builder()
            .topic(KafkaTopics.PAYMENT_TOPIC)
            .aggregateType(AGGREGATE_TYPE)
            .aggregateId(transaction.getOrderId().toString())
            .eventType(eventType)
            .eventVersion(EVENT_VERSION)
            .payload(payload)
            .build();
    UUID eventId = outboxWriter.write(message);
    log.info(
        "Queued {} {} for payment transaction {} of order {}",
        eventType,
        eventId,
        transaction.getId(),
        transaction.getOrderId());
    return eventId;
  }
}
