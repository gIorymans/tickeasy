package com.tickeasy.booking.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.booking.event.consumer.PaymentEventsConsumer;
import com.tickeasy.booking.model.dto.payment.RefundFailedPayload;
import com.tickeasy.booking.model.dto.payment.RefundRetryScheduledPayload;
import com.tickeasy.booking.model.dto.payment.RefundStatusUnknownPayload;
import com.tickeasy.booking.model.dto.payment.RefundSucceededPayload;
import com.tickeasy.booking.model.dto.payment.RefundSupersededPayload;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.common.outbox.OutboxWriter;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Valid;
import jakarta.validation.Validator;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Profile;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile({"dev", "local"})
@RequestMapping("/api/v1/internal/dev/refund-results")
@RequiredArgsConstructor
public class DevFakeRefundResultController {

  public record DevRefundResultRequest(@NotBlank String eventType, @NotNull JsonNode payload) {}

  private final OutboxWriter outboxWriter;
  private final ObjectMapper objectMapper;
  private final Validator validator;

  @PostMapping
  @Transactional
  public ApiResponse<Map<String, Object>> publish(
      @Valid @RequestBody DevRefundResultRequest request) {
    String eventType = request.eventType();
    String orderId =
        switch (eventType) {
          case PaymentEventsConsumer.EVENT_TYPE_REFUND_SUCCEEDED ->
              validate(request.payload(), RefundSucceededPayload.class).orderId();
          case PaymentEventsConsumer.EVENT_TYPE_REFUND_FAILED ->
              validate(request.payload(), RefundFailedPayload.class).orderId();
          case PaymentEventsConsumer.EVENT_TYPE_REFUND_RETRY_SCHEDULED ->
              validate(request.payload(), RefundRetryScheduledPayload.class).orderId();
          case PaymentEventsConsumer.EVENT_TYPE_REFUND_STATUS_UNKNOWN ->
              validate(request.payload(), RefundStatusUnknownPayload.class).orderId();
          case PaymentEventsConsumer.EVENT_TYPE_REFUND_SUPERSEDED ->
              validate(request.payload(), RefundSupersededPayload.class).orderId();
          default ->
              throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Unsupported eventType");
        };

    OutboxMessage message =
        OutboxMessage.builder()
            .topic(KafkaTopics.PAYMENT_TOPIC)
            .aggregateType("PAYMENT_REFUND")
            .aggregateId(orderId)
            .eventType(eventType)
            .eventVersion(1)
            .payload(request.payload())
            .build();
    UUID eventId = outboxWriter.write(message);
    return ApiResponse.success(
        Map.of("eventId", eventId, "eventType", eventType, "topic", KafkaTopics.PAYMENT_TOPIC),
        "Fake payment refund result queued");
  }

  private <T> T validate(JsonNode node, Class<T> type) {
    try {
      T parsed = objectMapper.treeToValue(node, type);
      Set<ConstraintViolation<T>> violations = validator.validate(parsed);
      if (!violations.isEmpty()) {
        throw new BusinessException(
            ErrorCode.VALIDATION_ERROR, violations.iterator().next().getMessage());
      }
      return parsed;
    } catch (BusinessException ex) {
      throw ex;
    } catch (Exception ex) {
      throw new BusinessException(ErrorCode.VALIDATION_ERROR, ex.getMessage());
    }
  }
}
