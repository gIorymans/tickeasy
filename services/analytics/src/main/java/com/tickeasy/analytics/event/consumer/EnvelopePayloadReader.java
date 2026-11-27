package com.tickeasy.analytics.event.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.event.EventEnvelope;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class EnvelopePayloadReader {

  private final ObjectMapper objectMapper;
  private final Validator validator;

  public <T> T readAndValidate(EventEnvelope envelope, Class<T> payloadType) {
    String eventType = envelope.eventType();
    if (envelope.payload() == null || envelope.payload().isNull()) {
      throw new IllegalArgumentException(eventType + " " + envelope.eventId() + " has no payload");
    }
    T payload;
    try {
      payload = objectMapper.treeToValue(envelope.payload(), payloadType);
    } catch (JsonProcessingException e) {
      throw new IllegalArgumentException(
          eventType + " " + envelope.eventId() + " payload is not readable", e);
    }
    Set<ConstraintViolation<T>> violations = validator.validate(payload);
    if (!violations.isEmpty()) {
      ConstraintViolation<T> first = violations.iterator().next();
      throw new IllegalArgumentException(
          eventType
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
