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

  // Catalog errors: public codes are stable identifiers for client handling.
  CATALOG_SESSION_ID_INVALID(
      "CATALOG_SESSION_ID_INVALID", 400, "Session ID must be a valid ObjectId"),
  CATALOG_SESSION_NOT_FOUND("CATALOG_SESSION_NOT_FOUND", 404, "Session not found"),
  CATALOG_TICKET_TYPE_ID_INVALID(
      "CATALOG_TICKET_TYPE_ID_INVALID", 400, "Ticket type ID must be a valid ObjectId"),
  CATALOG_TICKET_TYPE_NOT_FOUND("CATALOG_TICKET_TYPE_NOT_FOUND", 404, "Ticket type not found"),
  CATALOG_TICKET_TYPE_INPUT_INVALID(
      "CATALOG_TICKET_TYPE_INPUT_INVALID", 400, "Invalid ticket type configuration"),
  CATALOG_PRICE_TIER_ID_INVALID(
      "CATALOG_PRICE_TIER_ID_INVALID", 400, "Price tier ID must be a valid ObjectId"),
  CATALOG_PRICE_TIER_NOT_FOUND("CATALOG_PRICE_TIER_NOT_FOUND", 404, "Price tier not found"),
  CATALOG_PRICE_TIER_INPUT_INVALID(
      "CATALOG_PRICE_TIER_INPUT_INVALID", 400, "Invalid price tier configuration"),
  CATALOG_GROUP_DISCOUNT_ID_INVALID(
      "CATALOG_GROUP_DISCOUNT_ID_INVALID", 400, "Group discount ID must be a valid ObjectId"),
  CATALOG_GROUP_DISCOUNT_NOT_FOUND(
      "CATALOG_GROUP_DISCOUNT_NOT_FOUND", 404, "Group discount not found"),
  CATALOG_GROUP_DISCOUNT_INPUT_INVALID(
      "CATALOG_GROUP_DISCOUNT_INPUT_INVALID", 400, "Invalid group discount configuration"),
  CATALOG_GROUP_DISCOUNT_CONFLICT(
      "CATALOG_GROUP_DISCOUNT_CONFLICT", 409, "Ticket type already has a group discount"),
  CATALOG_SALES_POLICY_INPUT_INVALID(
      "CATALOG_SALES_POLICY_INPUT_INVALID", 400, "Invalid sales policy configuration"),
  CATALOG_REFUND_POLICY_INPUT_INVALID(
      "CATALOG_REFUND_POLICY_INPUT_INVALID", 400, "Invalid refund policy configuration"),
  CATALOG_FINANCE_CONFIG_UNAVAILABLE(
      "CATALOG_FINANCE_CONFIG_UNAVAILABLE", 503, "Platform finance configuration unavailable"),
  CATALOG_SESSION_INPUT_INVALID(
      "CATALOG_SESSION_INPUT_INVALID", 400, "Invalid session configuration or time window"),
  CATALOG_BANNER_INVALID(
      "CATALOG_BANNER_INVALID",
      400,
      "Banner must be a valid PNG/JPEG up to 5 MiB and 40 megapixels"),
  CATALOG_STORAGE_UNAVAILABLE("CATALOG_STORAGE_UNAVAILABLE", 503, "Banner storage unavailable"),
  CATALOG_EVENT_ID_REQUIRED("CATALOG_EVENT_ID_REQUIRED", 400, "Event ID is required"),
  CATALOG_EVENT_ID_INVALID("CATALOG_EVENT_ID_INVALID", 400, "Event ID must be a canonical UUID"),
  CATALOG_EVENT_NOT_FOUND("CATALOG_EVENT_NOT_FOUND", 404, "Event not found"),
  CATALOG_EVENT_INPUT_INVALID("CATALOG_EVENT_INPUT_INVALID", 400, "Invalid event content"),
  CATALOG_IDENTITY_UNAVAILABLE(
      "CATALOG_IDENTITY_UNAVAILABLE", 503, "Identity authorization unavailable"),
  CATALOG_EVENT_FIELD_NOT_ALLOWED(
      "CATALOG_EVENT_FIELD_NOT_ALLOWED", 400, "Field cannot be changed by this API"),
  CATALOG_CATEGORY_INVALID("CATALOG_CATEGORY_INVALID", 400, "Category must exist and be active"),
  CATALOG_EVENT_STATE_CONFLICT(
      "CATALOG_EVENT_STATE_CONFLICT", 409, "Event state does not allow this operation"),
  CATALOG_EVENT_REVIEW_REQUIRED(
      "CATALOG_EVENT_REVIEW_REQUIRED", 409, "Important changes require approval"),
  CATALOG_EVENT_CONCURRENT_UPDATE(
      "CATALOG_EVENT_CONCURRENT_UPDATE", 409, "Event changed; reload and retry"),
  CATALOG_SEAT_MAP_ID_INVALID(
      "CATALOG_SEAT_MAP_ID_INVALID", 400, "Seat-map ID must be a valid ObjectId"),
  CATALOG_SEAT_MAP_NOT_FOUND("CATALOG_SEAT_MAP_NOT_FOUND", 404, "Seat map not found"),
  CATALOG_SEAT_MAP_LOCKED(
      "CATALOG_SEAT_MAP_LOCKED", 400, "Seat map is locked and cannot be changed"),
  CATALOG_SEAT_MAP_IN_USE(
      "CATALOG_SEAT_MAP_IN_USE", 400, "Seat map is already used by an event session"),
  CATALOG_SEAT_MAP_NAME_REQUIRED(
      "CATALOG_SEAT_MAP_NAME_REQUIRED", 400, "Seat-map name is required"),
  CATALOG_SEAT_MAP_NAME_TOO_LONG(
      "CATALOG_SEAT_MAP_NAME_TOO_LONG", 400, "Seat-map name must not exceed 255 characters"),
  CATALOG_ZONES_REQUIRED("CATALOG_ZONES_REQUIRED", 400, "At least one zone is required"),
  CATALOG_ZONE_REQUIRED("CATALOG_ZONE_REQUIRED", 400, "Zone must not be null"),
  CATALOG_ZONE_ID_REQUIRED("CATALOG_ZONE_ID_REQUIRED", 400, "Zone ID is required"),
  CATALOG_ZONE_ID_INVALID(
      "CATALOG_ZONE_ID_INVALID",
      400,
      "Zone ID must contain 1 to 64 letters, digits, underscores or hyphens"),
  CATALOG_ZONE_ID_DUPLICATED("CATALOG_ZONE_ID_DUPLICATED", 400, "Zone IDs must be unique"),
  CATALOG_ZONE_NAME_REQUIRED("CATALOG_ZONE_NAME_REQUIRED", 400, "Zone name is required"),
  CATALOG_ZONE_NAME_TOO_LONG(
      "CATALOG_ZONE_NAME_TOO_LONG", 400, "Zone name must not exceed 255 characters"),
  CATALOG_ZONE_COLOR_REQUIRED("CATALOG_ZONE_COLOR_REQUIRED", 400, "Zone color is required"),
  CATALOG_ZONE_COLOR_INVALID(
      "CATALOG_ZONE_COLOR_INVALID", 400, "Zone color must be a six-digit hex color"),
  CATALOG_ZONE_TYPE_REQUIRED("CATALOG_ZONE_TYPE_REQUIRED", 400, "Zone type is required"),
  CATALOG_ZONE_TYPE_INVALID("CATALOG_ZONE_TYPE_INVALID", 400, "Zone type must be SEATED or GA"),
  CATALOG_SEATED_CAPACITY_NOT_ALLOWED(
      "CATALOG_SEATED_CAPACITY_NOT_ALLOWED", 400, "SEATED zones must not define capacity"),
  CATALOG_GA_CAPACITY_INVALID(
      "CATALOG_GA_CAPACITY_INVALID", 400, "GA zone capacity must be positive"),
  CATALOG_SEATED_ZONE_EMPTY(
      "CATALOG_SEATED_ZONE_EMPTY", 400, "Every SEATED zone must contain at least one seat"),
  CATALOG_SEAT_REQUIRED("CATALOG_SEAT_REQUIRED", 400, "Seat must not be null"),
  CATALOG_SEAT_ZONE_REQUIRED("CATALOG_SEAT_ZONE_REQUIRED", 400, "Seat zone ID is required"),
  CATALOG_SEAT_ZONE_INVALID(
      "CATALOG_SEAT_ZONE_INVALID", 400, "Seat must reference an existing SEATED zone"),
  CATALOG_SEAT_ROW_REQUIRED("CATALOG_SEAT_ROW_REQUIRED", 400, "Seat row is required"),
  CATALOG_SEAT_ROW_TOO_LONG(
      "CATALOG_SEAT_ROW_TOO_LONG", 400, "Seat row must not exceed 32 characters"),
  CATALOG_SEAT_COLUMN_REQUIRED("CATALOG_SEAT_COLUMN_REQUIRED", 400, "Seat column is required"),
  CATALOG_SEAT_COLUMN_INVALID("CATALOG_SEAT_COLUMN_INVALID", 400, "Seat column must be positive"),
  CATALOG_SEAT_LABEL_REQUIRED("CATALOG_SEAT_LABEL_REQUIRED", 400, "Seat label is required"),
  CATALOG_SEAT_LABEL_TOO_LONG(
      "CATALOG_SEAT_LABEL_TOO_LONG", 400, "Seat label must not exceed 64 characters"),
  CATALOG_SEAT_LABEL_DUPLICATED("CATALOG_SEAT_LABEL_DUPLICATED", 400, "Seat labels must be unique"),
  CATALOG_SEAT_POSITION_DUPLICATED(
      "CATALOG_SEAT_POSITION_DUPLICATED", 400, "Seat positions must be unique"),
  CATALOG_ORGANIZATION_REQUIRED(
      "CATALOG_ORGANIZATION_REQUIRED", 403, "No active organization for the current account"),
  CATALOG_ORGANIZATION_ID_INVALID(
      "CATALOG_ORGANIZATION_ID_INVALID",
      403,
      "Invalid organization identity for the current account"),
  CATALOG_REQUEST_BODY_INVALID(
      "CATALOG_REQUEST_BODY_INVALID",
      400,
      "Request body is missing, malformed or contains an invalid value type"),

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
