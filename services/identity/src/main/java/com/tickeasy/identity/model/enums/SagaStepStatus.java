package com.tickeasy.identity.model.enums;

/** State of one saga step that another service carries out and confirms through Kafka. */
public enum SagaStepStatus {
  /** The request event was written to the outbox; the other service has not answered yet. */
  PENDING,
  CONFIRMED
}
