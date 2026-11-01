package com.tickeasy.common.outbox;

public enum OutboxStatus {
  PENDING,
  PUBLISHED,
  /** Gave up after the maximum number of attempts; needs manual investigation. */
  FAILED
}
