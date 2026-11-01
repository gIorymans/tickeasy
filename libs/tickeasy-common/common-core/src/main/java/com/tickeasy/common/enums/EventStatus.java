package com.tickeasy.common.enums;

/** Lifecycle of an event; mirrors {@code events.status} in docs/07-databases/catalog-service.md. */
public enum EventStatus {
  DRAFT,
  PENDING_APPROVAL,
  APPROVED,
  REJECTED,
  PUBLISHED,
  COMPLETED,
  CANCELLED
}
