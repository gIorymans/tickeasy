package com.tickeasy.common.event;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.SendResult;
import org.springframework.stereotype.Component;

@Slf4j
@Component
public class KafkaEventPublisher {

  private final KafkaTemplate<String, String> kafkaTemplate;
  private final ObjectMapper objectMapper;

  public KafkaEventPublisher(
      KafkaTemplate<String, String> kafkaTemplate, ObjectMapper objectMapper) {
    this.kafkaTemplate = kafkaTemplate;
    this.objectMapper = objectMapper;
  }

  public void publishEvent(String topic, DomainEvent<?> event) {
    String payload = "";
    try {
      payload = objectMapper.writeValueAsString(event);
    } catch (JsonProcessingException e) {
      log.error("Failed to parse JSON for event: {}", event.getEventId(), e);
      throw new BusinessException(
          ErrorCode.KAFKA_PUBLISH_ERROR, "Failed to serialize event: " + e.getMessage());
    }

    String key = event.getAggregateId();
    if (key == null || key.isEmpty()) {
      key = UUID.randomUUID().toString();
    }

    CompletableFuture<SendResult<String, String>> future = kafkaTemplate.send(topic, key, payload);

    future.whenComplete(
        (result, ex) -> {
          if (ex == null) {
            log.debug(
                "Successfully published event to topic=[{}] with key=[{}]",
                topic,
                result.getProducerRecord().key());
          } else {
            log.error(
                "Failed to publish event to topic=[{}] with key=[{}]. Error: {}",
                topic,
                event.getAggregateId(),
                ex.getMessage());
          }
        });
  }
}
