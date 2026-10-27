package com.tickeasy.common.outbox;

/** System error raised when an outbox or inbox operation cannot be completed. */
public class OutboxException extends RuntimeException {

  public OutboxException(String message, Throwable cause) {
    super(message, cause);
  }
}
