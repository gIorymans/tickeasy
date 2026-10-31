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
  MALFORMED_REQUEST("ERR_MALFORMED_REQUEST", 400, "Request body is missing or not valid JSON"),

  // Waiting Room Error Codes
  WAITING_ROOM_SESSION_ID_INVALID(
      "ERR_WAITING_ROOM_SESSION_ID_INVALID",
      400,
      "sessionId is required and must be 1-64 letters, digits or hyphens"),
  WAITING_ROOM_MODE_INVALID(
      "ERR_WAITING_ROOM_MODE_INVALID", 400, "mode is required and must be AUTO, ON or OFF"),
  WAITING_ROOM_ENTRY_NOT_FOUND(
      "ERR_WAITING_ROOM_ENTRY_NOT_FOUND",
      404,
      "Waiting room entry does not exist, has expired or belongs to another account"),
  WAITING_ROOM_ADMIN_REQUIRED(
      "ERR_WAITING_ROOM_ADMIN_REQUIRED", 403, "Only platform admins can switch the waiting room"),
  WAITING_ROOM_WEBHOOK_UNAUTHORIZED(
      "ERR_WAITING_ROOM_WEBHOOK_UNAUTHORIZED", 401, "Webhook secret is missing or invalid"),
  WAITING_ROOM_WEBHOOK_NOT_CONFIGURED(
      "ERR_WAITING_ROOM_WEBHOOK_NOT_CONFIGURED",
      500,
      "Waiting room webhook secret is not configured on the gateway"),
  WAITING_ROOM_UNAVAILABLE(
      "ERR_WAITING_ROOM_UNAVAILABLE", 503, "Waiting room storage is unavailable, please retry"),

  // Voucher Error Codes
  VOUCHER_NOT_FOUND(
      "ERR_VOUCHER_NOT_FOUND", 404, "Voucher does not exist or belongs to another organization"),
  VOUCHER_EVENT_ID_INVALID(
      "ERR_VOUCHER_EVENT_ID_INVALID", 400, "eventId must be a 24-character hexadecimal id"),
  VOUCHER_CODE_INVALID(
      "ERR_VOUCHER_CODE_INVALID",
      400,
      "code is required and must be 3-50 letters, digits, hyphens or underscores"),
  VOUCHER_CODE_TAKEN("ERR_VOUCHER_CODE_TAKEN", 409, "Another voucher already uses this code"),
  VOUCHER_DISCOUNT_INVALID(
      "ERR_VOUCHER_DISCOUNT_INVALID",
      400,
      "Percentage must be 1-100 with a positive maximum discount; a fixed amount must be positive"),
  VOUCHER_PERIOD_INVALID(
      "ERR_VOUCHER_PERIOD_INVALID",
      400,
      "validFrom and validUntil are required, validFrom must be before validUntil and validUntil in the future"),
  VOUCHER_LIMIT_INVALID(
      "ERR_VOUCHER_LIMIT_INVALID",
      400,
      "Usage limits must be at least 1, the minimum order amount at least 0, and maxUsage not below the uses so far"),
  VOUCHER_TICKET_TYPE_INVALID(
      "ERR_VOUCHER_TICKET_TYPE_INVALID", 400, "ticketTypeIds must be 24-character hexadecimal ids"),
  VOUCHER_STATUS_TRANSITION_INVALID(
      "ERR_VOUCHER_STATUS_TRANSITION_INVALID",
      409,
      "The voucher cannot change to this status from its current status"),

  MALFORMED_REQUEST(
      "ERR_MALFORMED_REQUEST", 400, "Request body is missing, not valid JSON or has a wrong type"),

  // Voucher Error Codes
  VOUCHER_NOT_FOUND("ERR_VOUCHER_NOT_FOUND", 404, "Voucher does not exist"),
  VOUCHER_EVENT_ID_INVALID(
      "ERR_VOUCHER_EVENT_ID_INVALID", 400, "eventId must be a 24-character hexadecimal id"),
  VOUCHER_CODE_INVALID(
      "ERR_VOUCHER_CODE_INVALID",
      400,
      "code is required and must be 3-50 letters, digits, hyphens or underscores"),
  VOUCHER_CODE_TAKEN("ERR_VOUCHER_CODE_TAKEN", 409, "Another voucher already uses this code"),
  VOUCHER_CODE_LOCKED(
      "ERR_VOUCHER_CODE_LOCKED", 409, "The code of a published voucher cannot be changed"),
  VOUCHER_DISCOUNT_INVALID(
      "ERR_VOUCHER_DISCOUNT_INVALID",
      400,
      "Percentage must be 1-100 with a positive maximum discount; a fixed amount must be positive"),
  VOUCHER_PERIOD_INVALID(
      "ERR_VOUCHER_PERIOD_INVALID",
      400,
      "validFrom and validUntil are required, validFrom must be before validUntil and validUntil"
          + " in the future"),
  VOUCHER_LIMIT_INVALID(
      "ERR_VOUCHER_LIMIT_INVALID",
      400,
      "Usage limits must be at least 1, the minimum order amount at least 0, and maxUsage not"
          + " below the uses so far"),
  VOUCHER_TICKET_TYPE_INVALID(
      "ERR_VOUCHER_TICKET_TYPE_INVALID", 400, "ticketTypeIds must be 24-character hexadecimal ids"),
  VOUCHER_TARGET_INVALID(
      "ERR_VOUCHER_TARGET_INVALID",
      400,
      "targetType must be ALL, CATEGORY or EVENT; CATEGORY and EVENT need 24-character hexadecimal"
          + " targetIds, ALL takes none"),
  VOUCHER_STATUS_INVALID(
      "ERR_VOUCHER_STATUS_INVALID",
      400,
      "status must be DRAFT, ACTIVE, PAUSED, EXHAUSTED or EXPIRED"),
  VOUCHER_STATUS_TRANSITION_INVALID(
      "ERR_VOUCHER_STATUS_TRANSITION_INVALID",
      409,
      "The voucher cannot change to this status from its current status"),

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
  INVALID_PAGE_SIZE("ERR_PAGE_SIZE", 400, "Page size must be between 1 and 100"),
  INVALID_PAGE_SORT("ERR_PAGE_SORT", 400, "sortBy or sortDirection is not supported");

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
