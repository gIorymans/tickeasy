package com.tickeasy.common.exception;

public enum ErrorCode {
  RESOURCE_NOT_FOUND("ERR_NOT_FOUND", 404, "Resource not found"),
  UNAUTHORIZED("ERR_UNAUTHORIZED", 401, "Unauthorized"),
  FORBIDDEN("ERR_FORBIDDEN", 403, "Access denied"),
  VALIDATION_ERROR("ERR_VALIDATION", 400, "Validation error"),
  BUSINESS_ERROR("ERR_BUSINESS", 400, "Business error"),
  INTERNAL_ERROR("ERR_INTERNAL", 500, "Internal server error"),
  STORAGE_ERROR("ERR_STORAGE", 500, "Storage operation failed"),
  KAFKA_PUBLISH_ERROR("ERR_KAFKA_PUBLISH", 500, "Failed to publish event to Kafka"),
  RATE_LIMIT_EXCEEDED("ERR_RATE_LIMIT_EXCEEDED", 429, "Too many requests, please retry later"),

  // Idempotency Error Codes
  IDEMPOTENCY_KEY_REQUIRED(
      "ERR_IDEMPOTENCY_KEY_REQUIRED", 400, "Idempotency-Key header is required"),
  IDEMPOTENCY_KEY_INVALID("ERR_IDEMPOTENCY_KEY_INVALID", 400, "Idempotency-Key header is invalid"),
  IDEMPOTENCY_KEY_REUSED(
      "ERR_IDEMPOTENCY_KEY_REUSED",
      422,
      "Idempotency-Key was already used with a different request"),
  IDEMPOTENCY_REQUEST_IN_PROGRESS(
      "ERR_IDEMPOTENCY_REQUEST_IN_PROGRESS",
      409,
      "A request with the same Idempotency-Key is still being processed"),

  // Validation Error Codes
  INVALID_PAGE_INDEX("ERR_PAGE_INDEX", 400, "Page index must not be less than zero"),
  INVALID_PAGE_SIZE("ERR_PAGE_SIZE", 400, "Page size must not be less than one");

  private final String code;
  private final int status;
  private final String message;

  ErrorCode(String code, int status, String message) {
    this.code = code;
    this.status = status;
    this.message = message;
  }

  public String getCode() {
    return code;
  }

  public int getStatus() {
    return status;
  }

  public String getMessage() {
    return message;
  }
}
