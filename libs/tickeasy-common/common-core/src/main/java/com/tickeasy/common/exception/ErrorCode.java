package com.tickeasy.common.exception;

import java.util.Optional;

public enum ErrorCode {
  RESOURCE_NOT_FOUND("ERR_NOT_FOUND", 404, "Resource not found"),
  UNAUTHORIZED("ERR_UNAUTHORIZED", 401, "Unauthorized"),
  FORBIDDEN("ERR_FORBIDDEN", 403, "Access denied"),
  VALIDATION_ERROR("ERR_VALIDATION", 400, "Validation error"),
  BUSINESS_ERROR("ERR_BUSINESS", 400, "Business error"),
  INTERNAL_ERROR("ERR_INTERNAL", 500, "Internal server error"),
  STORAGE_ERROR("ERR_STORAGE", 500, "Storage operation failed"),
  KAFKA_PUBLISH_ERROR("ERR_KAFKA_PUBLISH", 500, "Failed to publish event to Kafka"),
  ORGANIZATION_REQUIRED(
      "ERR_ORGANIZATION_REQUIRED", 403, "No active organization for the current account"),
  RATE_LIMIT_EXCEEDED("ERR_RATE_LIMIT_EXCEEDED", 429, "Too many requests, please retry later"),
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
  GATEWAY_ADMISSION_REQUIRED(
      "GATEWAY_ADMISSION_REQUIRED", 403, "Join the waiting room before booking this session"),

  MALFORMED_REQUEST(
      "ERR_MALFORMED_REQUEST", 400, "Request body is missing, not valid JSON or has a wrong type"),

  // Voucher Error Codes
  VOUCHER_NOT_FOUND(
      "ERR_VOUCHER_NOT_FOUND", 404, "Voucher does not exist or belongs to another organization"),
  VOUCHER_EVENT_ID_INVALID("ERR_VOUCHER_EVENT_ID_INVALID", 400, "eventId must be a canonical UUID"),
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
      "validFrom and validUntil are required, validFrom must be before validUntil and validUntil in the future"),
  VOUCHER_LIMIT_INVALID(
      "ERR_VOUCHER_LIMIT_INVALID",
      400,
      "Usage limits must be at least 1, the minimum order amount at least 0, and maxUsage not below the uses so far"),
  VOUCHER_TICKET_TYPE_INVALID(
      "ERR_VOUCHER_TICKET_TYPE_INVALID", 400, "ticketTypeIds must be canonical UUIDs"),
  VOUCHER_TARGET_INVALID(
      "ERR_VOUCHER_TARGET_INVALID",
      400,
      "targetType must be ALL, CATEGORY or EVENT; CATEGORY takes category ObjectIds, EVENT event UUIDs"),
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

  // Request errors raised before a handler runs; each cause has its own code.
  REQUEST_BODY_INVALID(
      "ERR_REQUEST_BODY_INVALID",
      400,
      "Request body is missing, malformed or contains a value of the wrong type"),
  REQUEST_BODY_UNKNOWN_FIELD(
      "ERR_REQUEST_BODY_UNKNOWN_FIELD", 400, "Request body contains a field that is not allowed"),
  REQUEST_PARAMETER_REQUIRED(
      "ERR_REQUEST_PARAMETER_REQUIRED", 400, "A required request parameter is missing"),
  REQUEST_PARAMETER_TYPE_INVALID(
      "ERR_REQUEST_PARAMETER_TYPE_INVALID",
      400,
      "A request parameter has a value of the wrong type"),
  METHOD_NOT_ALLOWED(
      "ERR_METHOD_NOT_ALLOWED", 405, "HTTP method is not supported for this endpoint"),
  UNSUPPORTED_MEDIA_TYPE("ERR_UNSUPPORTED_MEDIA_TYPE", 415, "Content type is not supported"),
  REQUEST_PART_REQUIRED("ERR_REQUEST_PART_REQUIRED", 400, "A required multipart part is missing"),
  UPLOAD_TOO_LARGE("ERR_UPLOAD_TOO_LARGE", 400, "Uploaded file exceeds the size limit"),

  // Catalog errors: public codes are stable identifiers for client handling.
  CATALOG_SESSION_ID_INVALID(
      "CATALOG_SESSION_ID_INVALID", 400, "Session ID must be a valid ObjectId"),
  CATALOG_SESSION_NOT_FOUND("CATALOG_SESSION_NOT_FOUND", 404, "Session not found"),
  CATALOG_TICKET_TYPE_ID_INVALID(
      "CATALOG_TICKET_TYPE_ID_INVALID", 400, "Ticket type ID must be a valid ObjectId"),
  CATALOG_TICKET_TYPE_NOT_FOUND("CATALOG_TICKET_TYPE_NOT_FOUND", 404, "Ticket type not found"),
  CATALOG_TICKET_TYPE_INPUT_INVALID(
      "CATALOG_TICKET_TYPE_INPUT_INVALID", 400, "Invalid ticket type configuration"),
  CATALOG_TICKET_TYPE_NAME_REQUIRED(
      "CATALOG_TICKET_TYPE_NAME_REQUIRED", 400, "Ticket type name is required"),
  CATALOG_TICKET_TYPE_NAME_TOO_LONG(
      "CATALOG_TICKET_TYPE_NAME_TOO_LONG",
      400,
      "Ticket type name must not exceed 255 characters per language"),
  CATALOG_TICKET_TYPE_PRICE_REQUIRED(
      "CATALOG_TICKET_TYPE_PRICE_REQUIRED", 400, "Ticket type price is required"),
  CATALOG_TICKET_TYPE_PRICE_INVALID(
      "CATALOG_TICKET_TYPE_PRICE_INVALID", 400, "Ticket type price must not be negative"),
  CATALOG_TICKET_TYPE_QUANTITY_REQUIRED(
      "CATALOG_TICKET_TYPE_QUANTITY_REQUIRED", 400, "Ticket type total quantity is required"),
  CATALOG_TICKET_TYPE_QUANTITY_INVALID(
      "CATALOG_TICKET_TYPE_QUANTITY_INVALID", 400, "Ticket type total quantity must be positive"),
  CATALOG_TICKET_TYPE_SEAT_TYPE_REQUIRED(
      "CATALOG_TICKET_TYPE_SEAT_TYPE_REQUIRED", 400, "Ticket type seat type is required"),
  CATALOG_TICKET_TYPE_SEAT_TYPE_INVALID(
      "CATALOG_TICKET_TYPE_SEAT_TYPE_INVALID", 400, "Ticket type seat type must be NUMBERED or GA"),
  CATALOG_TICKET_TYPE_ZONES_REQUIRED(
      "CATALOG_TICKET_TYPE_ZONES_REQUIRED", 400, "Ticket type needs at least one zone"),
  CATALOG_TICKET_TYPE_ZONE_INVALID(
      "CATALOG_TICKET_TYPE_ZONE_INVALID",
      400,
      "Ticket type zone must be a non-blank ID of at most 64 characters"),
  CATALOG_TICKET_TYPE_ZONES_DUPLICATED(
      "CATALOG_TICKET_TYPE_ZONES_DUPLICATED", 400, "Ticket type zones must be unique"),
  CATALOG_TICKET_TYPE_MAX_PER_ORDER_REQUIRED(
      "CATALOG_TICKET_TYPE_MAX_PER_ORDER_REQUIRED", 400, "Ticket type per-order limit is required"),
  CATALOG_TICKET_TYPE_MAX_PER_ORDER_INVALID(
      "CATALOG_TICKET_TYPE_MAX_PER_ORDER_INVALID",
      400,
      "Ticket type per-order limit must be positive"),
  CATALOG_TICKET_TYPE_MAX_PER_ORDER_EXCEEDS_QUANTITY(
      "CATALOG_TICKET_TYPE_MAX_PER_ORDER_EXCEEDS_QUANTITY",
      400,
      "Ticket type per-order limit must not exceed its total quantity"),
  CATALOG_TICKET_TYPE_SALE_START_REQUIRED(
      "CATALOG_TICKET_TYPE_SALE_START_REQUIRED", 400, "Ticket type sale start is required"),
  CATALOG_TICKET_TYPE_SALE_END_REQUIRED(
      "CATALOG_TICKET_TYPE_SALE_END_REQUIRED", 400, "Ticket type sale end is required"),
  CATALOG_TICKET_TYPE_SALE_WINDOW_INVALID(
      "CATALOG_TICKET_TYPE_SALE_WINDOW_INVALID",
      400,
      "Ticket type sale end must be after its sale start"),
  CATALOG_TICKET_TYPE_SALE_OUTSIDE_EVENT_WINDOW(
      "CATALOG_TICKET_TYPE_SALE_OUTSIDE_EVENT_WINDOW",
      400,
      "Ticket type sale window must fit inside the event sale window"),
  CATALOG_TICKET_TYPE_ZONE_NOT_FOUND(
      "CATALOG_TICKET_TYPE_ZONE_NOT_FOUND",
      400,
      "Ticket type zone does not exist in the selected seat map"),
  CATALOG_TICKET_TYPE_ZONE_TYPE_MISMATCH(
      "CATALOG_TICKET_TYPE_ZONE_TYPE_MISMATCH",
      400,
      "Ticket type seat type does not match the type of its zones"),
  CATALOG_TICKET_TYPE_QUANTITY_EXCEEDS_CAPACITY(
      "CATALOG_TICKET_TYPE_QUANTITY_EXCEEDS_CAPACITY",
      400,
      "Ticket type quantity exceeds the capacity of its general admission zones"),
  CATALOG_PRICE_TIER_ID_INVALID(
      "CATALOG_PRICE_TIER_ID_INVALID", 400, "Price tier ID must be a valid ObjectId"),
  CATALOG_PRICE_TIER_NOT_FOUND("CATALOG_PRICE_TIER_NOT_FOUND", 404, "Price tier not found"),
  CATALOG_PRICE_TIER_INPUT_INVALID(
      "CATALOG_PRICE_TIER_INPUT_INVALID", 400, "Invalid price tier configuration"),
  CATALOG_PRICE_TIER_TYPE_REQUIRED(
      "CATALOG_PRICE_TIER_TYPE_REQUIRED", 400, "Price tier type is required"),
  CATALOG_PRICE_TIER_TYPE_INVALID(
      "CATALOG_PRICE_TIER_TYPE_INVALID", 400, "Price tier type must be TIME or QUANTITY"),
  CATALOG_PRICE_TIER_PRICE_REQUIRED(
      "CATALOG_PRICE_TIER_PRICE_REQUIRED", 400, "Price tier price is required"),
  CATALOG_PRICE_TIER_PRICE_INVALID(
      "CATALOG_PRICE_TIER_PRICE_INVALID", 400, "Price tier price must not be negative"),
  CATALOG_PRICE_TIER_PRICE_NOT_DISCOUNTED(
      "CATALOG_PRICE_TIER_PRICE_NOT_DISCOUNTED",
      400,
      "Price tier price must be lower than the ticket price"),
  CATALOG_PRICE_TIER_QUANTITY_INVALID(
      "CATALOG_PRICE_TIER_QUANTITY_INVALID", 400, "Price tier quantity must be positive"),
  CATALOG_PRICE_TIER_QUANTITY_EXCEEDS_TOTAL(
      "CATALOG_PRICE_TIER_QUANTITY_EXCEEDS_TOTAL",
      400,
      "Price tier quantity must not exceed ticket quantity"),
  CATALOG_PRICE_TIER_TIME_WINDOW_INVALID(
      "CATALOG_PRICE_TIER_TIME_WINDOW_INVALID",
      400,
      "Price tier time window is incomplete or invalid"),
  CATALOG_PRICE_TIER_TIME_OUTSIDE_SALE_WINDOW(
      "CATALOG_PRICE_TIER_TIME_OUTSIDE_SALE_WINDOW",
      400,
      "Price tier time window must fit inside the ticket sale window"),
  CATALOG_PRICE_TIER_TIME_OVERLAP(
      "CATALOG_PRICE_TIER_TIME_OVERLAP",
      409,
      "Price tier time window overlaps another tier of the same ticket type"),
  CATALOG_PRICE_TIER_CONFIGURATION_INVALID(
      "CATALOG_PRICE_TIER_CONFIGURATION_INVALID", 400, "Price tier fields do not match its type"),
  CATALOG_PRICE_TIER_PATCH_INVALID(
      "CATALOG_PRICE_TIER_PATCH_INVALID", 400, "Price tier patch must contain non-null fields"),
  CATALOG_GROUP_DISCOUNT_ID_INVALID(
      "CATALOG_GROUP_DISCOUNT_ID_INVALID", 400, "Group discount ID must be a valid ObjectId"),
  CATALOG_GROUP_DISCOUNT_NOT_FOUND(
      "CATALOG_GROUP_DISCOUNT_NOT_FOUND", 404, "Group discount not found"),
  CATALOG_GROUP_DISCOUNT_INPUT_INVALID(
      "CATALOG_GROUP_DISCOUNT_INPUT_INVALID", 400, "Invalid group discount configuration"),
  CATALOG_GROUP_DISCOUNT_TICKET_TYPE_REQUIRED(
      "CATALOG_GROUP_DISCOUNT_TICKET_TYPE_REQUIRED", 400, "Ticket type ID is required"),
  CATALOG_GROUP_DISCOUNT_TICKET_TYPE_INVALID(
      "CATALOG_GROUP_DISCOUNT_TICKET_TYPE_INVALID", 400, "Ticket type ID must be a valid ObjectId"),
  CATALOG_GROUP_DISCOUNT_MIN_QUANTITY_REQUIRED(
      "CATALOG_GROUP_DISCOUNT_MIN_QUANTITY_REQUIRED", 400, "Minimum quantity is required"),
  CATALOG_GROUP_DISCOUNT_MIN_QUANTITY_INVALID(
      "CATALOG_GROUP_DISCOUNT_MIN_QUANTITY_INVALID", 400, "Minimum quantity must be at least two"),
  CATALOG_GROUP_DISCOUNT_MIN_QUANTITY_EXCEEDS_ORDER_LIMIT(
      "CATALOG_GROUP_DISCOUNT_MIN_QUANTITY_EXCEEDS_ORDER_LIMIT",
      400,
      "Minimum quantity must not exceed the ticket per-order limit"),
  CATALOG_GROUP_DISCOUNT_TYPE_REQUIRED(
      "CATALOG_GROUP_DISCOUNT_TYPE_REQUIRED", 400, "Discount type is required"),
  CATALOG_GROUP_DISCOUNT_TYPE_INVALID(
      "CATALOG_GROUP_DISCOUNT_TYPE_INVALID",
      400,
      "Discount type must be PERCENTAGE or FIXED_AMOUNT"),
  CATALOG_GROUP_DISCOUNT_RATE_INVALID(
      "CATALOG_GROUP_DISCOUNT_RATE_INVALID",
      400,
      "Percentage discount rate must be between 1 and 9999 basis points"),
  CATALOG_GROUP_DISCOUNT_AMOUNT_INVALID(
      "CATALOG_GROUP_DISCOUNT_AMOUNT_INVALID", 400, "Fixed discount amount must be positive"),
  CATALOG_GROUP_DISCOUNT_AMOUNT_EXCEEDS_ORDER_VALUE(
      "CATALOG_GROUP_DISCOUNT_AMOUNT_EXCEEDS_ORDER_VALUE",
      400,
      "Fixed discount amount must be lower than the qualifying order value"),
  CATALOG_GROUP_DISCOUNT_CONFIGURATION_INVALID(
      "CATALOG_GROUP_DISCOUNT_CONFIGURATION_INVALID",
      400,
      "Discount value fields do not match the discount type"),
  CATALOG_GROUP_DISCOUNT_PATCH_INVALID(
      "CATALOG_GROUP_DISCOUNT_PATCH_INVALID",
      400,
      "Group discount patch must contain non-null fields"),
  CATALOG_GROUP_DISCOUNT_CONFLICT(
      "CATALOG_GROUP_DISCOUNT_CONFLICT", 409, "Ticket type already has a group discount"),
  CATALOG_SALES_POLICY_MAX_TICKETS_INVALID(
      "CATALOG_SALES_POLICY_MAX_TICKETS_INVALID",
      400,
      "Maximum tickets per account must be between 2 and 4"),
  CATALOG_SALES_POLICY_SALE_WINDOW_INVALID(
      "CATALOG_SALES_POLICY_SALE_WINDOW_INVALID",
      400,
      "Sale window needs both ends and must close after it opens"),
  CATALOG_SALES_POLICY_WAITING_ROOM_REQUIRED(
      "CATALOG_SALES_POLICY_WAITING_ROOM_REQUIRED", 400, "Waiting-room setting is required"),
  CATALOG_SALES_POLICY_RECIPIENT_IDENTITY_REQUIRED(
      "CATALOG_SALES_POLICY_RECIPIENT_IDENTITY_REQUIRED",
      400,
      "Recipient identity setting is required"),
  CATALOG_REFUND_POLICY_TYPE_REQUIRED(
      "CATALOG_REFUND_POLICY_TYPE_REQUIRED", 400, "Refund policy type is required"),
  CATALOG_REFUND_POLICY_TYPE_INVALID(
      "CATALOG_REFUND_POLICY_TYPE_INVALID", 400, "Refund policy type is invalid"),
  CATALOG_REFUND_POLICY_DESCRIPTION_REQUIRED(
      "CATALOG_REFUND_POLICY_DESCRIPTION_REQUIRED", 400, "Refund policy description is required"),
  CATALOG_REFUND_POLICY_DESCRIPTION_INVALID(
      "CATALOG_REFUND_POLICY_DESCRIPTION_INVALID",
      400,
      "Refund policy description must contain Vietnamese and English text up to 2000 characters"),
  CATALOG_REFUND_POLICY_TIERS_INVALID(
      "CATALOG_REFUND_POLICY_TIERS_INVALID", 400, "Refund policy tiers are invalid"),
  CATALOG_REFUND_POLICY_TIER_REQUIRED(
      "CATALOG_REFUND_POLICY_TIER_REQUIRED", 400, "Refund policy tier must not be null"),
  CATALOG_REFUND_POLICY_HOURS_REQUIRED(
      "CATALOG_REFUND_POLICY_HOURS_REQUIRED", 400, "Hours before session are required"),
  CATALOG_REFUND_POLICY_HOURS_INVALID(
      "CATALOG_REFUND_POLICY_HOURS_INVALID", 400, "Hours before session must not be negative"),
  CATALOG_REFUND_POLICY_RATE_REQUIRED(
      "CATALOG_REFUND_POLICY_RATE_REQUIRED", 400, "Refund rate is required"),
  CATALOG_REFUND_POLICY_RATE_INVALID(
      "CATALOG_REFUND_POLICY_RATE_INVALID", 400, "Refund rate exceeds the platform limit"),
  CATALOG_REFUND_POLICY_HOURS_DUPLICATED(
      "CATALOG_REFUND_POLICY_HOURS_DUPLICATED", 400, "Refund tier hours must be unique"),
  CATALOG_REFUND_POLICY_RATE_ORDER_INVALID(
      "CATALOG_REFUND_POLICY_RATE_ORDER_INVALID",
      400,
      "Refund rates must not increase nearer the session"),
  CATALOG_FINANCE_CONFIG_UNAVAILABLE(
      "CATALOG_FINANCE_CONFIG_UNAVAILABLE", 503, "Platform finance configuration unavailable"),
  CATALOG_SESSION_STARTS_AT_REQUIRED(
      "CATALOG_SESSION_STARTS_AT_REQUIRED", 400, "Session start time is required"),
  CATALOG_SESSION_ENDS_AT_REQUIRED(
      "CATALOG_SESSION_ENDS_AT_REQUIRED", 400, "Session end time is required"),
  CATALOG_SESSION_CHECKIN_OPENS_AT_REQUIRED(
      "CATALOG_SESSION_CHECKIN_OPENS_AT_REQUIRED", 400, "Check-in opening time is required"),
  CATALOG_SESSION_CHECKIN_CLOSES_AT_REQUIRED(
      "CATALOG_SESSION_CHECKIN_CLOSES_AT_REQUIRED", 400, "Check-in closing time is required"),
  CATALOG_SESSION_PATCH_EMPTY(
      "CATALOG_SESSION_PATCH_EMPTY", 400, "Session patch must contain at least one field"),
  CATALOG_SESSION_START_IN_PAST(
      "CATALOG_SESSION_START_IN_PAST", 400, "Session start time must be in the future"),
  CATALOG_SESSION_END_BEFORE_START(
      "CATALOG_SESSION_END_BEFORE_START", 400, "Session end time must be after its start time"),
  CATALOG_SESSION_CHECKIN_WINDOW_INVALID(
      "CATALOG_SESSION_CHECKIN_WINDOW_INVALID",
      400,
      "Check-in must open by the session start and close after it, at most 24 hours past the end"),
  CATALOG_SESSION_STATE_CONFLICT(
      "CATALOG_SESSION_STATE_CONFLICT", 409, "Session status does not allow this operation"),
  CATALOG_BANNER_REQUIRED("CATALOG_BANNER_REQUIRED", 400, "Banner file is required"),
  CATALOG_BANNER_TOO_LARGE("CATALOG_BANNER_TOO_LARGE", 400, "Banner must not exceed 5 MiB"),
  CATALOG_BANNER_TYPE_INVALID(
      "CATALOG_BANNER_TYPE_INVALID", 400, "Banner must be a PNG or JPEG image"),
  CATALOG_BANNER_CORRUPT("CATALOG_BANNER_CORRUPT", 400, "Banner content is not a readable image"),
  CATALOG_BANNER_DIMENSIONS_INVALID(
      "CATALOG_BANNER_DIMENSIONS_INVALID", 400, "Banner must not exceed 40 megapixels"),
  CATALOG_STORAGE_UNAVAILABLE("CATALOG_STORAGE_UNAVAILABLE", 503, "Banner storage unavailable"),
  CATALOG_EVENT_ID_REQUIRED("CATALOG_EVENT_ID_REQUIRED", 400, "Event ID is required"),
  CATALOG_EVENT_ID_INVALID("CATALOG_EVENT_ID_INVALID", 400, "Event ID must be a canonical UUID"),
  CATALOG_EVENT_NOT_FOUND("CATALOG_EVENT_NOT_FOUND", 404, "Event not found"),
  CATALOG_EVENT_PATCH_EMPTY(
      "CATALOG_EVENT_PATCH_EMPTY", 400, "Event patch must contain at least one field"),
  CATALOG_IDENTITY_UNAVAILABLE(
      "CATALOG_IDENTITY_UNAVAILABLE", 503, "Identity authorization unavailable"),
  CATALOG_CATEGORY_INVALID("CATALOG_CATEGORY_INVALID", 400, "Category must exist and be active"),
  CATALOG_EVENT_STATE_CONFLICT(
      "CATALOG_EVENT_STATE_CONFLICT", 409, "Event state does not allow this operation"),
  CATALOG_EVENT_REVIEW_REQUIRED(
      "CATALOG_EVENT_REVIEW_REQUIRED", 409, "Important changes require approval"),
  CATALOG_EVENT_CONCURRENT_UPDATE(
      "CATALOG_EVENT_CONCURRENT_UPDATE", 409, "Event changed; reload and retry"),
  CATALOG_SEAT_MAP_ID_INVALID(
      "CATALOG_SEAT_MAP_ID_INVALID", 400, "Seat-map ID must be a valid ObjectId"),
  CATALOG_SEAT_MAP_ID_REQUIRED("CATALOG_SEAT_MAP_ID_REQUIRED", 400, "Seat-map ID is required"),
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
  CATALOG_ZONE_CAPACITY_INVALID(
      "CATALOG_ZONE_CAPACITY_INVALID", 400, "Zone capacity must be a positive integer"),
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
  CATALOG_SEAT_POSITION_INVALID(
      "CATALOG_SEAT_POSITION_INVALID", 400, "Seat canvas position must not be negative"),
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
  CATALOG_EVENT_SLUG_INVALID(
      "CATALOG_EVENT_SLUG_INVALID",
      400,
      "Event slug must contain lowercase letters, digits and hyphens only"),
  CATALOG_EVENT_SEARCH_KEYWORD_INVALID(
      "CATALOG_EVENT_SEARCH_KEYWORD_INVALID",
      400,
      "Search keyword is missing, too short or too long"),
  CATALOG_EVENT_SEARCH_FILTER_INVALID(
      "CATALOG_EVENT_SEARCH_FILTER_INVALID", 400, "Invalid event search filter"),
  CATALOG_EVENT_SEARCH_SORT_INVALID(
      "CATALOG_EVENT_SEARCH_SORT_INVALID", 400, "Unsupported event search sort"),
  CATALOG_EVENT_SEARCH_UNAVAILABLE(
      "CATALOG_EVENT_SEARCH_UNAVAILABLE", 503, "Event search temporarily unavailable"),
  CATALOG_EVENT_SEARCH_LIMIT_INVALID(
      "CATALOG_EVENT_SEARCH_LIMIT_INVALID", 400, "Suggestion limit must be between 1 and 10"),
  CATALOG_EVENT_STATUS_INVALID(
      "CATALOG_EVENT_STATUS_INVALID", 400, "Event status is not a known status"),
  CATALOG_EVENT_NAME_REQUIRED("CATALOG_EVENT_NAME_REQUIRED", 400, "Event name is required"),
  CATALOG_EVENT_CONTENT_LOCALE_INVALID(
      "CATALOG_EVENT_CONTENT_LOCALE_INVALID", 400, "Content language must be vi or en"),
  CATALOG_EVENT_CATEGORY_REQUIRED(
      "CATALOG_EVENT_CATEGORY_REQUIRED", 400, "Event category is required"),
  CATALOG_EVENT_VENUE_REQUIRED("CATALOG_EVENT_VENUE_REQUIRED", 400, "Event venue is required"),
  CATALOG_LOCALIZED_TEXT_REQUIRED(
      "CATALOG_LOCALIZED_TEXT_REQUIRED", 400, "Text must be given in at least one language"),
  CATALOG_VENUE_NAME_REQUIRED("CATALOG_VENUE_NAME_REQUIRED", 400, "Venue name is required"),
  CATALOG_VENUE_ADDRESS_REQUIRED(
      "CATALOG_VENUE_ADDRESS_REQUIRED", 400, "Venue address is required"),
  CATALOG_VENUE_CITY_REQUIRED("CATALOG_VENUE_CITY_REQUIRED", 400, "Venue city is required"),
  CATALOG_VENUE_CITY_CODE_REQUIRED(
      "CATALOG_VENUE_CITY_CODE_REQUIRED", 400, "Venue city code is required"),
  CATALOG_VENUE_CITY_NAME_REQUIRED(
      "CATALOG_VENUE_CITY_NAME_REQUIRED", 400, "Venue city name is required"),
  CATALOG_VENUE_LOCATION_REQUIRED(
      "CATALOG_VENUE_LOCATION_REQUIRED", 400, "Venue location is required"),
  CATALOG_VENUE_LOCATION_TYPE_INVALID(
      "CATALOG_VENUE_LOCATION_TYPE_INVALID", 400, "Venue location type must be Point"),
  CATALOG_VENUE_COORDINATES_INVALID(
      "CATALOG_VENUE_COORDINATES_INVALID",
      400,
      "Venue coordinates must be [longitude, latitude] within -180..180 and -90..90"),
  CATALOG_VENUE_CAPACITY_REQUIRED(
      "CATALOG_VENUE_CAPACITY_REQUIRED", 400, "Venue maximum capacity is required"),
  CATALOG_VENUE_CAPACITY_INVALID(
      "CATALOG_VENUE_CAPACITY_INVALID", 400, "Venue maximum capacity must be positive"),
  CATALOG_FAQ_REQUIRED("CATALOG_FAQ_REQUIRED", 400, "FAQ entry must not be null"),
  CATALOG_FAQ_QUESTION_REQUIRED("CATALOG_FAQ_QUESTION_REQUIRED", 400, "FAQ question is required"),
  CATALOG_FAQ_ANSWER_REQUIRED("CATALOG_FAQ_ANSWER_REQUIRED", 400, "FAQ answer is required"),

  // Ticketing service
  TICKET_ID_INVALID("TICKET_ID_INVALID", 400, "Ticket ID must be a canonical UUID"),
  TICKET_TIMEFRAME_INVALID("TICKET_TIMEFRAME_INVALID", 400, "timeframe must be UPCOMING or PAST"),
  TICKET_NOT_FOUND("TICKET_NOT_FOUND", 404, "Ticket not found"),
  TICKET_ACCESS_DENIED("TICKET_ACCESS_DENIED", 403, "Ticket belongs to another account"),
  TICKET_BOOKING_UNAVAILABLE(
      "TICKET_BOOKING_UNAVAILABLE", 503, "Ticket owner cannot be verified right now, please retry"),
  TICKET_CATALOG_UNAVAILABLE(
      "TICKET_CATALOG_UNAVAILABLE", 503, "Session schedule is unavailable right now, please retry"),
  TICKET_SESSION_NOT_FOUND(
      "TICKET_SESSION_NOT_FOUND", 404, "Session of the ticket no longer exists in Catalog"),

  // Booking service: session booking context, seats and reservations (holds).
  BOOKING_SESSION_ID_INVALID(
      "BOOKING_SESSION_ID_INVALID", 400, "Session ID must be a canonical UUID"),
  BOOKING_SESSION_NOT_FOUND("BOOKING_SESSION_NOT_FOUND", 404, "Session not found"),
  BOOKING_ZONE_ID_INVALID("BOOKING_ZONE_ID_INVALID", 400, "zoneId must be 1-100 characters"),
  BOOKING_RESERVATION_ID_INVALID(
      "BOOKING_RESERVATION_ID_INVALID", 400, "Reservation ID must be a canonical UUID"),
  BOOKING_RESERVATION_NOT_FOUND(
      "BOOKING_RESERVATION_NOT_FOUND",
      404,
      "Reservation does not exist, has been purged or belongs to another account"),
  BOOKING_ITEMS_REQUIRED(
      "BOOKING_ITEMS_REQUIRED", 400, "Select at least one seat or general admission ticket"),
  BOOKING_ITEMS_TOO_MANY(
      "BOOKING_ITEMS_TOO_MANY", 400, "seatIds and gaItems must each have at most 10 entries"),
  BOOKING_SEAT_ID_INVALID(
      "BOOKING_SEAT_ID_INVALID", 400, "Every seat ID must be a 24-character hexadecimal ObjectId"),
  BOOKING_SEAT_DUPLICATED("BOOKING_SEAT_DUPLICATED", 400, "seatIds must not repeat a seat"),
  BOOKING_TICKET_TYPE_ID_INVALID(
      "BOOKING_TICKET_TYPE_ID_INVALID",
      400,
      "ticketTypeId is required and must be a canonical UUID"),
  BOOKING_TICKET_TYPE_DUPLICATED(
      "BOOKING_TICKET_TYPE_DUPLICATED", 400, "gaItems must not repeat a ticket type"),
  BOOKING_QUANTITY_INVALID(
      "BOOKING_QUANTITY_INVALID", 400, "quantity is required and must be between 1 and 10"),
  BOOKING_SEAT_NOT_FOUND(
      "BOOKING_SEAT_NOT_FOUND", 404, "Seat does not exist in this session or is not for sale"),
  BOOKING_TICKET_TYPE_NOT_FOUND(
      "BOOKING_TICKET_TYPE_NOT_FOUND", 404, "Ticket type does not belong to the session's event"),
  BOOKING_TICKET_TYPE_NOT_GA(
      "BOOKING_TICKET_TYPE_NOT_GA",
      400,
      "Numbered ticket types are booked by seatIds, not by quantity"),
  BOOKING_SESSION_NOT_ON_SALE(
      "BOOKING_SESSION_NOT_ON_SALE",
      409,
      "Session is cancelled, has started or its event is not on sale"),
  BOOKING_SALE_NOT_STARTED("BOOKING_SALE_NOT_STARTED", 409, "Ticket sales have not started yet"),
  BOOKING_SALE_ENDED("BOOKING_SALE_ENDED", 409, "Ticket sales have ended"),
  BOOKING_SALES_PAUSED("BOOKING_SALES_PAUSED", 409, "Ticket sales of this event are paused"),
  BOOKING_TICKET_TYPE_NOT_ON_SALE(
      "BOOKING_TICKET_TYPE_NOT_ON_SALE", 409, "A selected ticket type is outside its sale window"),
  BOOKING_MAX_PER_ORDER_EXCEEDED(
      "BOOKING_MAX_PER_ORDER_EXCEEDED",
      400,
      "A selected ticket type exceeds its maximum tickets per order"),
  BOOKING_TICKET_LIMIT_EXCEEDED(
      "BOOKING_TICKET_LIMIT_EXCEEDED",
      400,
      "Paid, pending and requested tickets exceed the account limit for this event"),
  BOOKING_ORPHAN_SEAT(
      "BOOKING_ORPHAN_SEAT", 400, "The selection would leave a single empty seat in a row"),
  BOOKING_RESERVATION_ALREADY_ACTIVE(
      "BOOKING_RESERVATION_ALREADY_ACTIVE",
      409,
      "The account already holds tickets for this event; continue or release that reservation"),
  BOOKING_SEAT_UNAVAILABLE(
      "BOOKING_SEAT_UNAVAILABLE", 409, "A selected seat has just been held or sold"),
  BOOKING_TICKETS_SOLD_OUT(
      "BOOKING_TICKETS_SOLD_OUT", 409, "Not enough tickets left for a selected ticket type"),
  BOOKING_INVENTORY_UNAVAILABLE(
      "BOOKING_INVENTORY_UNAVAILABLE",
      503,
      "Ticket inventory of this session is not ready, please retry"),

  // Booking service: checkout of a reservation (recipient, voucher and price summary).
  BOOKING_RESERVATION_EXPIRED(
      "BOOKING_RESERVATION_EXPIRED", 409, "The hold has expired; select the tickets again"),
  BOOKING_RESERVATION_RELEASED(
      "BOOKING_RESERVATION_RELEASED", 409, "The hold has been released; select the tickets again"),
  BOOKING_RECIPIENT_NAME_INVALID(
      "BOOKING_RECIPIENT_NAME_INVALID",
      400,
      "fullName is required and must be at most 255 characters"),
  BOOKING_RECIPIENT_EMAIL_INVALID(
      "BOOKING_RECIPIENT_EMAIL_INVALID",
      400,
      "email is required, must be a valid address and at most 255 characters"),
  BOOKING_RECIPIENT_PHONE_INVALID(
      "BOOKING_RECIPIENT_PHONE_INVALID",
      400,
      "phone is required and must be a Vietnamese mobile number (0 or +84 followed by 9 digits)"),
  BOOKING_RECIPIENT_IDENTITY_INVALID(
      "BOOKING_RECIPIENT_IDENTITY_INVALID", 400, "identityNumber must be a 12-digit citizen ID"),
  BOOKING_RECIPIENT_IDENTITY_REQUIRED(
      "BOOKING_RECIPIENT_IDENTITY_REQUIRED",
      400,
      "This event checks the identity of ticket holders; identityNumber is required"),
  BOOKING_VOUCHER_CODE_INVALID(
      "BOOKING_VOUCHER_CODE_INVALID",
      400,
      "code is required and must be 3-50 letters, digits, hyphens or underscores"),
  BOOKING_VOUCHER_NOT_FOUND("BOOKING_VOUCHER_NOT_FOUND", 404, "Voucher code does not exist"),
  BOOKING_VOUCHER_PAUSED("BOOKING_VOUCHER_PAUSED", 409, "Voucher is paused"),
  BOOKING_VOUCHER_NOT_STARTED("BOOKING_VOUCHER_NOT_STARTED", 409, "Voucher is not valid yet"),
  BOOKING_VOUCHER_EXPIRED("BOOKING_VOUCHER_EXPIRED", 409, "Voucher has expired"),
  BOOKING_VOUCHER_EXHAUSTED("BOOKING_VOUCHER_EXHAUSTED", 409, "Voucher has no uses left"),
  BOOKING_VOUCHER_ACCOUNT_LIMIT_REACHED(
      "BOOKING_VOUCHER_ACCOUNT_LIMIT_REACHED",
      400,
      "This account has already used the voucher the allowed number of times"),
  BOOKING_VOUCHER_EVENT_NOT_APPLICABLE(
      "BOOKING_VOUCHER_EVENT_NOT_APPLICABLE", 400, "Voucher does not apply to this event"),
  BOOKING_VOUCHER_TICKET_TYPE_NOT_APPLICABLE(
      "BOOKING_VOUCHER_TICKET_TYPE_NOT_APPLICABLE",
      400,
      "Voucher does not apply to the selected ticket types"),
  BOOKING_VOUCHER_NOT_COMBINABLE(
      "BOOKING_VOUCHER_NOT_COMBINABLE",
      400,
      "Voucher cannot be combined with the early bird or group prices of the selected tickets"),
  BOOKING_VOUCHER_MIN_ORDER_NOT_MET(
      "BOOKING_VOUCHER_MIN_ORDER_NOT_MET",
      400,
      "Eligible tickets do not reach the minimum order amount of the voucher"),
  BOOKING_VOUCHER_FREE_ORDER(
      "BOOKING_VOUCHER_FREE_ORDER", 400, "Vouchers do not apply to free tickets"),

  // Booking service: orders created from a reservation and their payment sessions.
  BOOKING_ORDER_ID_INVALID("BOOKING_ORDER_ID_INVALID", 400, "Order ID must be a canonical UUID"),
  BOOKING_ORDER_NOT_FOUND("BOOKING_ORDER_NOT_FOUND", 404, "Order not found"),
  BOOKING_ORDER_STATUS_INVALID(
      "BOOKING_ORDER_STATUS_INVALID",
      400,
      "status must be one of PENDING_PAYMENT, PAID, CANCELLATION_PENDING, CANCELLED"),
  BOOKING_RESERVATION_ALREADY_ORDERED(
      "BOOKING_RESERVATION_ALREADY_ORDERED",
      409,
      "An order has already been created from this reservation"),
  BOOKING_PRICE_CHANGED(
      "BOOKING_PRICE_CHANGED",
      409,
      "The amount to pay changed since the checkout was shown; review the new amount"),
  BOOKING_EXPECTED_PAYABLE_AMOUNT_INVALID(
      "BOOKING_EXPECTED_PAYABLE_AMOUNT_INVALID",
      400,
      "expectedPayableAmount must be a positive whole number of VND"),
  BOOKING_RECIPIENT_REQUIRED(
      "BOOKING_RECIPIENT_REQUIRED", 409, "Enter the ticket recipient before creating the order"),
  BOOKING_FREE_ORDER_UNSUPPORTED(
      "BOOKING_FREE_ORDER_UNSUPPORTED",
      409,
      "Orders with nothing to pay cannot be created yet; remove the free tickets or the voucher"),
  BOOKING_ORDER_ALREADY_PAID("BOOKING_ORDER_ALREADY_PAID", 409, "The order has already been paid"),
  BOOKING_ORDER_CANCELLED("BOOKING_ORDER_CANCELLED", 409, "The order has been cancelled"),
  BOOKING_ORDER_PAYMENT_EXPIRED(
      "BOOKING_ORDER_PAYMENT_EXPIRED",
      409,
      "The time to pay for the order has ended; select the tickets again"),
  BOOKING_PAYMENT_METHOD_CODE_INVALID(
      "BOOKING_PAYMENT_METHOD_CODE_INVALID",
      400,
      "methodCode is required, at most 50 characters of A-Z, 0-9 and _"),
  BOOKING_PAYMENT_UNAVAILABLE(
      "BOOKING_PAYMENT_UNAVAILABLE", 503, "Payment cannot be reached right now, please retry"),

  // Payment service
  PAYMENT_ORDER_ID_INVALID("PAYMENT_ORDER_ID_INVALID", 400, "orderId must be a canonical UUID"),
  PAYMENT_BUYER_ACCOUNT_ID_INVALID(
      "PAYMENT_BUYER_ACCOUNT_ID_INVALID", 400, "buyerAccountId must be a canonical UUID"),
  PAYMENT_TRANSACTION_ID_INVALID(
      "PAYMENT_TRANSACTION_ID_INVALID", 400, "paymentTransactionId must be a canonical UUID"),
  PAYMENT_METHOD_CODE_REQUIRED("PAYMENT_METHOD_CODE_REQUIRED", 400, "methodCode is required"),
  PAYMENT_AMOUNT_INVALID("PAYMENT_AMOUNT_INVALID", 400, "amount must be a positive VND integer"),
  PAYMENT_CURRENCY_UNSUPPORTED("PAYMENT_CURRENCY_UNSUPPORTED", 400, "Only VND is supported"),
  PAYMENT_EXPIRES_AT_INVALID(
      "PAYMENT_EXPIRES_AT_INVALID", 400, "expiresAt is required and must be in the future"),
  PAYMENT_IDEMPOTENCY_KEY_INVALID(
      "PAYMENT_IDEMPOTENCY_KEY_INVALID", 400, "idempotencyKey is required, at most 255 characters"),
  PAYMENT_IDEMPOTENCY_KEY_CONFLICT(
      "PAYMENT_IDEMPOTENCY_KEY_CONFLICT",
      409,
      "idempotencyKey was already used for another order or amount"),
  PAYMENT_METHOD_NOT_FOUND("PAYMENT_METHOD_NOT_FOUND", 404, "Payment method does not exist"),
  PAYMENT_METHOD_INACTIVE("PAYMENT_METHOD_INACTIVE", 409, "Payment method is not active"),
  PAYMENT_PROVIDER_UNSUPPORTED(
      "PAYMENT_PROVIDER_UNSUPPORTED",
      409,
      "No payment provider is configured for this method in the current environment"),
  PAYMENT_PROVIDER_UNAVAILABLE(
      "PAYMENT_PROVIDER_UNAVAILABLE", 503, "Payment provider cannot be reached, please retry"),
  PAYMENT_ORDER_ALREADY_PAID(
      "PAYMENT_ORDER_ALREADY_PAID", 409, "Order already has a successful payment transaction"),
  PAYMENT_TRANSACTION_NOT_FOUND(
      "PAYMENT_TRANSACTION_NOT_FOUND", 404, "Payment transaction does not exist"),
  PAYMENT_TRANSACTION_PROVIDER_MISMATCH(
      "PAYMENT_TRANSACTION_PROVIDER_MISMATCH",
      409,
      "Payment transaction was not created with the fake provider"),
  PAYMENT_RESULT_REQUIRED(
      "PAYMENT_RESULT_REQUIRED",
      400,
      "result is required and must be SUCCESS, FAILED or CANCELLED"),
  PAYMENT_FAILURE_REASON_TOO_LONG(
      "PAYMENT_FAILURE_REASON_TOO_LONG", 400, "failureReason must be at most 255 characters"),
  PAYMENT_CALLBACK_SIGNATURE_INVALID(
      "PAYMENT_CALLBACK_SIGNATURE_INVALID", 400, "Payment callback signature is invalid"),

  // Admin category management.
  CATALOG_CATEGORY_ID_INVALID(
      "CATALOG_CATEGORY_ID_INVALID", 400, "Category ID must be a valid ObjectId"),
  CATALOG_CATEGORY_NOT_FOUND("CATALOG_CATEGORY_NOT_FOUND", 404, "Category not found"),
  CATALOG_CATEGORY_NAME_REQUIRED(
      "CATALOG_CATEGORY_NAME_REQUIRED", 400, "Category name is required"),
  CATALOG_CATEGORY_NAME_VI_REQUIRED(
      "CATALOG_CATEGORY_NAME_VI_REQUIRED", 400, "Vietnamese category name must not be blank"),
  CATALOG_CATEGORY_NAME_EN_REQUIRED(
      "CATALOG_CATEGORY_NAME_EN_REQUIRED", 400, "English category name must not be blank"),
  CATALOG_CATEGORY_NAME_TOO_LONG(
      "CATALOG_CATEGORY_NAME_TOO_LONG", 400, "Category name must be at most 100 characters"),
  CATALOG_CATEGORY_SLUG_INVALID(
      "CATALOG_CATEGORY_SLUG_INVALID",
      400,
      "Slug must be 1-64 lowercase letters, digits or single hyphens between them"),
  CATALOG_CATEGORY_SLUG_UNAVAILABLE(
      "CATALOG_CATEGORY_SLUG_UNAVAILABLE",
      400,
      "A slug cannot be generated from the Vietnamese name; provide one"),
  CATALOG_CATEGORY_SLUG_CONFLICT(
      "CATALOG_CATEGORY_SLUG_CONFLICT", 409, "Another category already uses this slug"),
  CATALOG_CATEGORY_PATCH_EMPTY(
      "CATALOG_CATEGORY_PATCH_EMPTY", 400, "Category patch must contain at least one field"),
  CATALOG_CATEGORY_ORDER_REQUIRED(
      "CATALOG_CATEGORY_ORDER_REQUIRED", 400, "categoryIds must contain at least one ID"),
  CATALOG_CATEGORY_ORDER_ID_REQUIRED(
      "CATALOG_CATEGORY_ORDER_ID_REQUIRED", 400, "categoryIds must not contain null"),
  CATALOG_CATEGORY_ORDER_DUPLICATED(
      "CATALOG_CATEGORY_ORDER_DUPLICATED", 400, "categoryIds must not repeat an ID"),
  CATALOG_CATEGORY_ORDER_MISMATCH(
      "CATALOG_CATEGORY_ORDER_MISMATCH",
      409,
      "categoryIds must list every existing category exactly once"),
  CATALOG_CATEGORY_CONCURRENT_UPDATE(
      "CATALOG_CATEGORY_CONCURRENT_UPDATE", 409, "Categories changed; reload and retry"),

  // Admin featured events.
  CATALOG_FEATURED_EVENT_NOT_PUBLISHED(
      "CATALOG_FEATURED_EVENT_NOT_PUBLISHED", 409, "Only published events can be featured"),
  CATALOG_FEATURED_EVENT_ALREADY_EXISTS(
      "CATALOG_FEATURED_EVENT_ALREADY_EXISTS", 409, "Event is already featured"),
  CATALOG_FEATURED_EVENT_NOT_FOUND(
      "CATALOG_FEATURED_EVENT_NOT_FOUND", 404, "Event is not featured"),
  CATALOG_FEATURED_EVENT_ORDER_REQUIRED(
      "CATALOG_FEATURED_EVENT_ORDER_REQUIRED", 400, "eventIds must contain at least one ID"),
  CATALOG_FEATURED_EVENT_ORDER_ID_REQUIRED(
      "CATALOG_FEATURED_EVENT_ORDER_ID_REQUIRED", 400, "eventIds must not contain null"),
  CATALOG_FEATURED_EVENT_ORDER_DUPLICATED(
      "CATALOG_FEATURED_EVENT_ORDER_DUPLICATED", 400, "eventIds must not repeat an ID"),
  CATALOG_FEATURED_EVENT_ORDER_MISMATCH(
      "CATALOG_FEATURED_EVENT_ORDER_MISMATCH",
      409,
      "eventIds must list every featured event exactly once"),
  CATALOG_FEATURED_EVENT_CONCURRENT_UPDATE(
      "CATALOG_FEATURED_EVENT_CONCURRENT_UPDATE", 409, "Featured events changed; reload and retry"),

  // Pagination: both bounds of each parameter share one code.
  INVALID_PAGE_INDEX("ERR_PAGE_INDEX", 400, "Page index must not be less than zero"),
  INVALID_PAGE_SIZE("ERR_PAGE_SIZE", 400, "Page size must be between 1 and 100"),
  INVALID_PAGE_SORT("ERR_PAGE_SORT", 400, "sortBy or sortDirection is not supported"),

  // Analytics: organizer settlements and debts.
  ANALYTICS_IDENTITY_UNAVAILABLE(
      "ANALYTICS_IDENTITY_UNAVAILABLE", 503, "Organization access cannot be verified right now"),
  ANALYTICS_SETTLEMENT_ID_INVALID(
      "ANALYTICS_SETTLEMENT_ID_INVALID", 400, "Settlement ID must be a canonical UUID"),
  ANALYTICS_SETTLEMENT_NOT_FOUND(
      "ANALYTICS_SETTLEMENT_NOT_FOUND",
      404,
      "Settlement does not exist or belongs to another organization"),
  ANALYTICS_SETTLEMENT_STATUS_INVALID(
      "ANALYTICS_SETTLEMENT_STATUS_INVALID",
      400,
      "status must be CALCULATED, ON_HOLD, APPROVED, PARTIALLY_PAID, PAID or CANCELLED"),
  ANALYTICS_EVENT_ID_INVALID("ANALYTICS_EVENT_ID_INVALID", 400, "eventId must be a canonical UUID"),
  ANALYTICS_SETTLEMENT_ALREADY_PAID_OUT(
      "ANALYTICS_SETTLEMENT_ALREADY_PAID_OUT",
      409,
      "Settlement already has a successful payout; refund requests are no longer accepted"),
  ANALYTICS_SETTLEMENT_NOT_HOLDABLE(
      "ANALYTICS_SETTLEMENT_NOT_HOLDABLE", 409, "Settlement status does not allow a new hold"),
  ANALYTICS_SETTLEMENT_HOLD_RELEASED(
      "ANALYTICS_SETTLEMENT_HOLD_RELEASED",
      409,
      "The hold for this refund request was already released"),
  ANALYTICS_SETTLEMENT_ORGANIZATION_MISMATCH(
      "ANALYTICS_SETTLEMENT_ORGANIZATION_MISMATCH",
      403,
      "Settlement of the event belongs to another organization"),
  ANALYTICS_DEBT_ID_INVALID("ANALYTICS_DEBT_ID_INVALID", 400, "Debt ID must be a canonical UUID"),
  ANALYTICS_DEBT_NOT_FOUND(
      "ANALYTICS_DEBT_NOT_FOUND", 404, "Debt does not exist or belongs to another organization"),
  ANALYTICS_DEBT_STATUS_INVALID(
      "ANALYTICS_DEBT_STATUS_INVALID", 400, "status must be UNPAID or PAID"),
  ANALYTICS_DEBT_ALREADY_PAID("ANALYTICS_DEBT_ALREADY_PAID", 409, "Debt is already paid"),
  ANALYTICS_DEBT_PAYMENT_PENDING(
      "ANALYTICS_DEBT_PAYMENT_PENDING",
      409,
      "A payment of this debt is still waiting for verification"),
  ANALYTICS_DEBT_PAYMENT_AMOUNT_INVALID(
      "ANALYTICS_DEBT_PAYMENT_AMOUNT_INVALID", 400, "amount is required and must be positive"),
  ANALYTICS_DEBT_PAYMENT_AMOUNT_MISMATCH(
      "ANALYTICS_DEBT_PAYMENT_AMOUNT_MISMATCH",
      409,
      "amount must equal the remaining debt; partial payments are not supported"),
  ANALYTICS_DEBT_PAYMENT_BANK_TRANS_REF_INVALID(
      "ANALYTICS_DEBT_PAYMENT_BANK_TRANS_REF_INVALID",
      400,
      "bankTransRef is required and must not exceed 100 characters"),
  ANALYTICS_DEBT_PAYMENT_BANK_TRANS_REF_TAKEN(
      "ANALYTICS_DEBT_PAYMENT_BANK_TRANS_REF_TAKEN",
      409,
      "This bank transaction reference was already submitted"),
  ANALYTICS_DEBT_PAYMENT_PAID_AT_INVALID(
      "ANALYTICS_DEBT_PAYMENT_PAID_AT_INVALID",
      400,
      "paidAt is required and must not be in the future"),
  ANALYTICS_DEBT_PAYMENT_NOTE_INVALID(
      "ANALYTICS_DEBT_PAYMENT_NOTE_INVALID", 400, "note must not exceed 2000 characters"),
  ANALYTICS_DEBT_PAYMENT_PROOF_INVALID(
      "ANALYTICS_DEBT_PAYMENT_PROOF_INVALID",
      400,
      "proof is required and must be a PNG, JPEG or PDF file of at most 10 MB"),

  // Identity service
  AUTH_EMAIL_ALREADY_EXISTS("AUTH_EMAIL_ALREADY_EXISTS", 409, "Email is already registered"),
  AUTH_INVALID_CREDENTIALS("AUTH_INVALID_CREDENTIALS", 401, "Invalid email or password"),
  AUTH_ACCOUNT_LOCKED("AUTH_ACCOUNT_LOCKED", 403, "Account is locked"),
  AUTH_LOGIN_RATE_LIMITED(
      "AUTH_LOGIN_RATE_LIMITED", 429, "Too many failed login attempts, please try again later"),
  AUTH_OTP_INVALID_OR_EXPIRED("AUTH_OTP_INVALID_OR_EXPIRED", 400, "OTP is invalid or has expired"),
  AUTH_OTP_MAX_ATTEMPTS("AUTH_OTP_MAX_ATTEMPTS", 429, "Maximum OTP verification attempts exceeded"),
  AUTH_REFRESH_TOKEN_INVALID(
      "AUTH_REFRESH_TOKEN_INVALID", 401, "Refresh token is invalid or revoked"),
  AUTH_TERMS_NOT_ACCEPTED(
      "AUTH_TERMS_NOT_ACCEPTED", 400, "Terms and privacy policy must be accepted"),

  ACCOUNT_CURRENT_PASSWORD_INCORRECT(
      "ACCOUNT_CURRENT_PASSWORD_INCORRECT", 400, "Current password is incorrect"),
  ACCOUNT_DELETION_NOT_ELIGIBLE(
      "ACCOUNT_DELETION_NOT_ELIGIBLE", 409, "Account cannot be deleted due to active constraints"),
  ACCOUNT_STEPUP_REQUIRED(
      "ACCOUNT_STEPUP_REQUIRED", 403, "Step-up verification token is required or expired"),
  ACCOUNT_CONSTRAINT_CHECK_UNAVAILABLE(
      "ACCOUNT_CONSTRAINT_CHECK_UNAVAILABLE",
      503,
      "Account constraints cannot be checked right now"),

  ORG_APP_PLATFORM_STAFF_FORBIDDEN(
      "ORG_APP_PLATFORM_STAFF_FORBIDDEN", 403, "Platform staff cannot register an organization"),
  ORG_APP_ALREADY_IN_ORGANIZATION(
      "ORG_APP_ALREADY_IN_ORGANIZATION",
      409,
      "Account already belongs to an organization or has an active application"),
  ORG_APP_TAX_CODE_EXISTS(
      "ORG_APP_TAX_CODE_EXISTS",
      409,
      "Tax code is already registered by another organization or pending application"),
  ORG_APP_INVALID_STATE(
      "ORG_APP_INVALID_STATE",
      409,
      "Application cannot be modified or submitted in its current state"),
  ORG_APP_FIELD_LOCKED(
      "ORG_APP_FIELD_LOCKED",
      400,
      "Only requested supplement fields can be modified in NEED_INFO state"),
  ORG_APP_INCOMPLETE(
      "ORG_APP_INCOMPLETE", 400, "Application is missing required legal, bank, or document fields"),

  ORG_NOT_MEMBER("ORG_NOT_MEMBER", 403, "Account is not an active member of any organization"),
  ORG_REPRESENTATIVE_REQUIRED(
      "ORG_REPRESENTATIVE_REQUIRED",
      403,
      "Only the organization representative can perform this action"),
  ORG_REPRESENTATIVE_CANNOT_LEAVE(
      "ORG_REPRESENTATIVE_CANNOT_LEAVE",
      409,
      "Representative must transfer representative status before leaving"),
  ORG_TAX_CODE_CHANGE_FORBIDDEN(
      "ORG_TAX_CODE_CHANGE_FORBIDDEN",
      400,
      "Tax code cannot be changed; a new legal entity must register a new organization"),
  ORG_CHANGE_REQUEST_PENDING(
      "ORG_CHANGE_REQUEST_PENDING",
      409,
      "Another change request is already pending for this organization"),
  ORG_TRANSFER_TARGET_INVALID(
      "ORG_TRANSFER_TARGET_INVALID",
      400,
      "Target member must be an active ORG_MANAGER in the same organization"),
  ORG_TRANSFER_INVALID_OR_EXPIRED(
      "ORG_TRANSFER_INVALID_OR_EXPIRED",
      400,
      "Representative transfer request is invalid or expired"),
  ORG_CLOSURE_NOT_ELIGIBLE(
      "ORG_CLOSURE_NOT_ELIGIBLE",
      409,
      "Organization cannot be closed due to active events, unsettled payouts, or unpaid debts"),
  ORG_CONSTRAINT_CHECK_UNAVAILABLE(
      "ORG_CONSTRAINT_CHECK_UNAVAILABLE",
      503,
      "Organization constraints cannot be checked right now"),
  ORG_ROLE_CODE_INVALID(
      "ORG_ROLE_CODE_INVALID", 400, "Role must be ORG_MANAGER, EVENT_MANAGER or CHECKIN_STAFF"),
  ORG_MEMBER_NOT_FOUND(
      "ORG_MEMBER_NOT_FOUND", 404, "Active member not found in the current organization"),
  ORG_MEMBER_SELF_MANAGEMENT_FORBIDDEN(
      "ORG_MEMBER_SELF_MANAGEMENT_FORBIDDEN",
      409,
      "Members cannot change or remove their own membership here; use leave organization"),
  ORG_MEMBER_REPRESENTATIVE_PROTECTED(
      "ORG_MEMBER_REPRESENTATIVE_PROTECTED",
      409,
      "Representative cannot be demoted or removed; transfer representative status first"),
  ORG_INVITATION_EMAIL_INVALID(
      "ORG_INVITATION_EMAIL_INVALID",
      400,
      "Invitation email is required and must be a valid email address"),
  ORG_INVITATION_IDS_INVALID(
      "ORG_INVITATION_IDS_INVALID",
      400,
      "invitationIds must contain 1 to 100 distinct invitation identifiers"),
  ORG_INVITATION_NOT_FOUND("ORG_INVITATION_NOT_FOUND", 404, "Invitation not found"),
  ORG_INVITATION_ALREADY_PENDING(
      "ORG_INVITATION_ALREADY_PENDING",
      409,
      "A pending invitation already exists for this email in the organization"),
  ORG_INVITATION_ACCOUNT_IN_ORGANIZATION(
      "ORG_INVITATION_ACCOUNT_IN_ORGANIZATION",
      409,
      "Invited account already belongs to an organization"),
  ORG_INVITATION_ACCOUNT_HAS_APPLICATION(
      "ORG_INVITATION_ACCOUNT_HAS_APPLICATION",
      409,
      "Invited account has an organizer application in progress"),
  ORG_INVITATION_ACCOUNT_UNAVAILABLE(
      "ORG_INVITATION_ACCOUNT_UNAVAILABLE", 409, "Invited account is locked or deleted"),
  ORG_INVITATION_PLATFORM_STAFF_FORBIDDEN(
      "ORG_INVITATION_PLATFORM_STAFF_FORBIDDEN",
      409,
      "Platform staff accounts cannot join an organization"),
  ORG_INVITATION_EXPIRED("ORG_INVITATION_EXPIRED", 410, "Invitation has expired"),
  ORG_INVITATION_REVOKED("ORG_INVITATION_REVOKED", 410, "Invitation has been revoked"),
  ORG_INVITATION_ALREADY_RESPONDED(
      "ORG_INVITATION_ALREADY_RESPONDED", 409, "Invitation has already been accepted or rejected"),
  ORG_INVITATION_NOT_EXPIRED(
      "ORG_INVITATION_NOT_EXPIRED", 409, "Only expired invitations can be resent"),
  ORG_INVITATION_EMAIL_MISMATCH(
      "ORG_INVITATION_EMAIL_MISMATCH",
      403,
      "Invitation was sent to a different email address than the signed-in account"),
  ORG_INVITATION_ORGANIZATION_UNAVAILABLE(
      "ORG_INVITATION_ORGANIZATION_UNAVAILABLE",
      409,
      "Inviting organization is no longer accepting members"),

  IDENTITY_PLATFORM_STAFF_REQUIRED(
      "IDENTITY_PLATFORM_STAFF_REQUIRED",
      403,
      "Only active platform staff can access the admin workspace"),
  ADMIN_SEARCH_QUERY_INVALID(
      "ADMIN_SEARCH_QUERY_INVALID", 400, "Search term must contain 2 to 100 characters"),
  ADMIN_SEARCH_LIMIT_INVALID(
      "ADMIN_SEARCH_LIMIT_INVALID", 400, "Search limit must be between 1 and 20 per type"),
  ADMIN_AUDIT_LOG_TARGET_ID_INVALID(
      "ADMIN_AUDIT_LOG_TARGET_ID_INVALID", 400, "targetId must not exceed 100 characters"),
  ADMIN_AUDIT_LOG_TIME_RANGE_INVALID(
      "ADMIN_AUDIT_LOG_TIME_RANGE_INVALID", 400, "from must not be after to"),
  ADMIN_DOCUMENT_RECORD_TYPE_INVALID(
      "ADMIN_DOCUMENT_RECORD_TYPE_INVALID",
      400,
      "recordType must be ORGANIZER_APPLICATION or ORGANIZATION_CHANGE_REQUEST"),
  ADMIN_DOCUMENT_RECORD_ID_INVALID("ADMIN_DOCUMENT_RECORD_ID_INVALID", 400, "recordId is required"),
  ADMIN_DOCUMENT_RECORD_NOT_FOUND(
      "ADMIN_DOCUMENT_RECORD_NOT_FOUND",
      404,
      "Submitted organizer application or change request not found"),
  ADMIN_DOCUMENT_NOT_AVAILABLE(
      "ADMIN_DOCUMENT_NOT_AVAILABLE", 404, "The record has no document to view"),
  ADMIN_ORG_APP_NOT_FOUND(
      "ADMIN_ORG_APP_NOT_FOUND", 404, "Submitted organizer application not found"),
  ADMIN_ORG_APP_SEARCH_QUERY_INVALID(
      "ADMIN_ORG_APP_SEARCH_QUERY_INVALID", 400, "q must not exceed 100 characters"),
  ADMIN_ORG_APP_SORT_INVALID(
      "ADMIN_ORG_APP_SORT_INVALID",
      400,
      "sort must be submittedAt, -submittedAt, legalName or -legalName"),
  ADMIN_ORG_APP_TIME_RANGE_INVALID(
      "ADMIN_ORG_APP_TIME_RANGE_INVALID", 400, "submittedFrom must not be after submittedTo"),
  ADMIN_ORG_APP_INVALID_STATE(
      "ADMIN_ORG_APP_INVALID_STATE", 409, "Application status does not allow this action"),
  ADMIN_ORG_APP_ALREADY_CLAIMED(
      "ADMIN_ORG_APP_ALREADY_CLAIMED",
      409,
      "Application is already being reviewed by another admin"),
  ADMIN_ORG_APP_CLAIM_REQUIRED(
      "ADMIN_ORG_APP_CLAIM_REQUIRED",
      409,
      "Only the admin who claimed the application can perform this action"),
  ADMIN_ORG_APP_CONCURRENT_UPDATE(
      "ADMIN_ORG_APP_CONCURRENT_UPDATE",
      409,
      "Application was changed by another request; reload it and try again"),
  ADMIN_ORG_APP_APPLICANT_UNAVAILABLE(
      "ADMIN_ORG_APP_APPLICANT_UNAVAILABLE", 409, "Applicant account is no longer active"),
  ADMIN_ORG_APP_APPLICANT_IN_ORGANIZATION(
      "ADMIN_ORG_APP_APPLICANT_IN_ORGANIZATION", 409, "Applicant has joined another organization"),
  ADMIN_ORG_APP_APPLICANT_PLATFORM_STAFF(
      "ADMIN_ORG_APP_APPLICANT_PLATFORM_STAFF",
      409,
      "Applicant has become platform staff and cannot own an organization"),
  ADMIN_ORG_APP_SUPPLEMENT_FIELDS_INVALID(
      "ADMIN_ORG_APP_SUPPLEMENT_FIELDS_INVALID",
      400,
      "fields must list 1 to 20 distinct supplementable application fields"),
  ADMIN_ORG_APP_NOTE_INVALID(
      "ADMIN_ORG_APP_NOTE_INVALID", 400, "note is required and must not exceed 2000 characters"),
  ADMIN_ORG_APP_REJECTION_REASON_INVALID(
      "ADMIN_ORG_APP_REJECTION_REASON_INVALID",
      400,
      "reason must be TAX_CODE_INVALID, FORGED_DOCUMENT, RISK_CRITERIA, IMPERSONATION or OTHER"),
  ADMIN_ORG_CHANGE_NOT_FOUND(
      "ADMIN_ORG_CHANGE_NOT_FOUND", 404, "Organization legal change request not found"),
  ADMIN_ORG_CHANGE_SEARCH_QUERY_INVALID(
      "ADMIN_ORG_CHANGE_SEARCH_QUERY_INVALID", 400, "q must not exceed 100 characters"),
  ADMIN_ORG_CHANGE_SORT_INVALID(
      "ADMIN_ORG_CHANGE_SORT_INVALID", 400, "sort must be submittedAt or -submittedAt"),
  ADMIN_ORG_CHANGE_TIME_RANGE_INVALID(
      "ADMIN_ORG_CHANGE_TIME_RANGE_INVALID", 400, "submittedFrom must not be after submittedTo"),
  ADMIN_ORG_CHANGE_INVALID_STATE(
      "ADMIN_ORG_CHANGE_INVALID_STATE", 409, "Change request status does not allow this action"),
  ADMIN_ORG_CHANGE_ALREADY_CLAIMED(
      "ADMIN_ORG_CHANGE_ALREADY_CLAIMED",
      409,
      "Change request is already being reviewed by another admin"),
  ADMIN_ORG_CHANGE_CLAIM_REQUIRED(
      "ADMIN_ORG_CHANGE_CLAIM_REQUIRED",
      409,
      "Only the admin who claimed the change request can perform this action"),
  ADMIN_ORG_CHANGE_CONCURRENT_UPDATE(
      "ADMIN_ORG_CHANGE_CONCURRENT_UPDATE",
      409,
      "Change request or organization was changed by another request; reload and try again"),
  ADMIN_ORG_CHANGE_ORGANIZATION_UNAVAILABLE(
      "ADMIN_ORG_CHANGE_ORGANIZATION_UNAVAILABLE",
      409,
      "Organization is not active or suspended, so its legal data cannot be changed"),
  ADMIN_ORG_CHANGE_REQUESTER_NOT_REPRESENTATIVE(
      "ADMIN_ORG_CHANGE_REQUESTER_NOT_REPRESENTATIVE",
      409,
      "Requester is no longer the active representative of the organization"),
  ADMIN_ORG_CHANGE_SUPPLEMENT_FIELDS_INVALID(
      "ADMIN_ORG_CHANGE_SUPPLEMENT_FIELDS_INVALID",
      400,
      "fields must list 1 to 20 distinct supplementable change request fields"),
  ADMIN_ORG_CHANGE_NOTE_INVALID(
      "ADMIN_ORG_CHANGE_NOTE_INVALID", 400, "note is required and must not exceed 2000 characters"),
  ADMIN_ORG_CHANGE_REJECTION_REASON_INVALID(
      "ADMIN_ORG_CHANGE_REJECTION_REASON_INVALID",
      400,
      "reason must be TAX_CODE_INVALID, FORGED_DOCUMENT, RISK_CRITERIA, IMPERSONATION or OTHER"),

  // Identity Sprint 3: admin organization management
  ADMIN_ORG_NOT_FOUND("ADMIN_ORG_NOT_FOUND", 404, "Organization not found"),
  ADMIN_ORG_SEARCH_QUERY_INVALID(
      "ADMIN_ORG_SEARCH_QUERY_INVALID", 400, "q must not exceed 100 characters"),
  ADMIN_ORG_SORT_INVALID(
      "ADMIN_ORG_SORT_INVALID",
      400,
      "sort must be legalName or createdAt, optionally prefixed with -"),
  ADMIN_ORG_REASON_INVALID(
      "ADMIN_ORG_REASON_INVALID", 400, "reason is required and must not exceed 2000 characters"),
  ADMIN_ORG_STATUS_INVALID(
      "ADMIN_ORG_STATUS_INVALID", 409, "Organization status does not allow this action"),
  ADMIN_ORG_ALREADY_SUSPENDED(
      "ADMIN_ORG_ALREADY_SUSPENDED", 409, "Organization is already suspended"),
  ADMIN_ORG_NOT_SUSPENDED("ADMIN_ORG_NOT_SUSPENDED", 409, "Organization is not suspended"),
  ADMIN_ORG_REPRESENTATIVE_ACCOUNT_INVALID(
      "ADMIN_ORG_REPRESENTATIVE_ACCOUNT_INVALID", 400, "accountId is required and must be a UUID"),
  ADMIN_ORG_REPRESENTATIVE_NOTE_INVALID(
      "ADMIN_ORG_REPRESENTATIVE_NOTE_INVALID",
      400,
      "note is required and must not exceed 2000 characters"),
  ADMIN_ORG_REPRESENTATIVE_NOT_ELIGIBLE(
      "ADMIN_ORG_REPRESENTATIVE_NOT_ELIGIBLE",
      409,
      "The new representative must be an active organization manager of this organization"),
  ADMIN_ORG_REPRESENTATIVE_UNCHANGED(
      "ADMIN_ORG_REPRESENTATIVE_UNCHANGED", 409, "This member is already the representative"),
  ADMIN_ORG_CONTENT_FIELD_INVALID(
      "ADMIN_ORG_CONTENT_FIELD_INVALID", 400, "field must be DISPLAY_NAME, LOGO or DESCRIPTION"),
  ADMIN_ORG_CONTENT_REASON_INVALID(
      "ADMIN_ORG_CONTENT_REASON_INVALID",
      400,
      "reason is required and must not exceed 2000 characters"),
  ADMIN_ORG_CONTENT_NOTHING_TO_REMOVE(
      "ADMIN_ORG_CONTENT_NOTHING_TO_REMOVE", 409, "The organization has no such content to remove"),
  ADMIN_ORG_CONCURRENT_UPDATE(
      "ADMIN_ORG_CONCURRENT_UPDATE",
      409,
      "Another change was saved to this organization first; reload and try again"),

  // Identity Sprint 3: event staff assignment and admin accounts
  ORG_EVENT_STAFF_MEMBER_ID_INVALID(
      "ORG_EVENT_STAFF_MEMBER_ID_INVALID", 400, "memberId is required and must be a UUID"),
  ORG_EVENT_STAFF_NOT_FOUND(
      "ORG_EVENT_STAFF_NOT_FOUND", 404, "Member is not assigned to this event"),
  ORG_EVENT_STAFF_ALREADY_ASSIGNED(
      "ORG_EVENT_STAFF_ALREADY_ASSIGNED", 409, "Member is already assigned to this event"),
  ORG_EVENT_STAFF_ROLE_NOT_ASSIGNABLE(
      "ORG_EVENT_STAFF_ROLE_NOT_ASSIGNABLE",
      409,
      "Organization managers cover every event and cannot be assigned to one event"),
  ORG_EVENT_STAFF_ASSIGN_FORBIDDEN(
      "ORG_EVENT_STAFF_ASSIGN_FORBIDDEN",
      403,
      "Event managers may only assign or remove check-in staff on events assigned to them"),
  ADMIN_ACCOUNT_NOT_FOUND("ADMIN_ACCOUNT_NOT_FOUND", 404, "Account not found"),
  ADMIN_ACCOUNT_STATUS_FILTER_INVALID(
      "ADMIN_ACCOUNT_STATUS_FILTER_INVALID", 400, "status must be ACTIVE, INACTIVE or LOCKED"),
  ADMIN_ACCOUNT_SEARCH_QUERY_INVALID(
      "ADMIN_ACCOUNT_SEARCH_QUERY_INVALID", 400, "q must not exceed 100 characters"),
  ADMIN_ACCOUNT_SORT_INVALID(
      "ADMIN_ACCOUNT_SORT_INVALID",
      400,
      "sort must be createdAt or name, optionally prefixed with '-'"),
  ADMIN_ACCOUNT_REASON_INVALID(
      "ADMIN_ACCOUNT_REASON_INVALID",
      400,
      "reason is required and must not exceed 1000 characters"),
  ADMIN_ACCOUNT_ALREADY_LOCKED("ADMIN_ACCOUNT_ALREADY_LOCKED", 409, "Account is already locked"),
  ADMIN_ACCOUNT_NOT_LOCKED("ADMIN_ACCOUNT_NOT_LOCKED", 409, "Account is not locked"),
  ADMIN_ACCOUNT_STATUS_NOT_LOCKABLE(
      "ADMIN_ACCOUNT_STATUS_NOT_LOCKABLE", 409, "Only active accounts can be locked"),
  ADMIN_ACCOUNT_SELF_LOCK_FORBIDDEN(
      "ADMIN_ACCOUNT_SELF_LOCK_FORBIDDEN", 403, "Platform staff cannot lock their own account"),
  ADMIN_ACCOUNT_PLATFORM_STAFF_PROTECTED(
      "ADMIN_ACCOUNT_PLATFORM_STAFF_PROTECTED", 403, "Platform staff accounts cannot be locked"),

  // Catalog Sprint 2
  CATALOG_EVENT_STATUS_NOT_EDITABLE(
      "CATALOG_EVENT_STATUS_NOT_EDITABLE", 409, "Event status does not allow this operation"),
  CATALOG_EVENT_CHANGE_REQUIRES_APPROVAL(
      "CATALOG_EVENT_CHANGE_REQUIRES_APPROVAL",
      409,
      "Changing this field on an approved event requires an approved change request"),
  CATALOG_EVENT_SESSIONS_REQUIRED(
      "CATALOG_EVENT_SESSIONS_REQUIRED", 409, "Event must have at least one session"),
  CATALOG_EVENT_TICKET_TYPES_REQUIRED(
      "CATALOG_EVENT_TICKET_TYPES_REQUIRED", 409, "Event must have at least one ticket class"),
  CATALOG_EVENT_SUBMIT_INVALID_STATUS(
      "CATALOG_EVENT_SUBMIT_INVALID_STATUS",
      409,
      "Only draft or rejected events can be submitted for approval"),
  CATALOG_EVENT_SUBMISSION_NOT_PENDING(
      "CATALOG_EVENT_SUBMISSION_NOT_PENDING", 409, "Event does not have a pending submission"),
  CATALOG_EVENT_SALE_WINDOW_REQUIRED(
      "CATALOG_EVENT_SALE_WINDOW_REQUIRED",
      409,
      "Event sale start and end times are required before submission"),
  CATALOG_EVENT_BANNER_REQUIRED(
      "CATALOG_EVENT_BANNER_REQUIRED", 409, "Event banner is required before submission"),
  CATALOG_SUBMISSION_ALREADY_CLAIMED(
      "CATALOG_SUBMISSION_ALREADY_CLAIMED",
      409,
      "Event submission is already claimed by another admin"),
  CATALOG_SUBMISSION_NOT_ASSIGNED_TO_YOU(
      "CATALOG_SUBMISSION_NOT_ASSIGNED_TO_YOU",
      409,
      "Event submission must be claimed by you before reviewing"),
  CATALOG_REJECTION_REASON_REQUIRED(
      "CATALOG_REJECTION_REASON_REQUIRED",
      400,
      "Rejection reason is required and must not exceed 1000 characters"),
  CATALOG_CHANGE_REQUEST_NOT_FOUND(
      "CATALOG_CHANGE_REQUEST_NOT_FOUND", 404, "Event change request not found"),
  CATALOG_CHANGE_REQUEST_ID_INVALID(
      "CATALOG_CHANGE_REQUEST_ID_INVALID",
      400,
      "Change request ID must be a 24-character hex ObjectId"),
  CATALOG_CHANGE_REQUEST_ALREADY_PENDING(
      "CATALOG_CHANGE_REQUEST_ALREADY_PENDING", 409, "Event already has a pending change request"),
  CATALOG_CHANGE_REQUEST_NOT_PENDING(
      "CATALOG_CHANGE_REQUEST_NOT_PENDING", 409, "Change request is no longer pending"),
  CATALOG_CHANGE_REQUEST_ALREADY_CLAIMED(
      "CATALOG_CHANGE_REQUEST_ALREADY_CLAIMED",
      409,
      "Change request is already claimed by another admin"),
  CATALOG_CHANGE_REQUEST_NOT_ASSIGNED_TO_YOU(
      "CATALOG_CHANGE_REQUEST_NOT_ASSIGNED_TO_YOU",
      409,
      "Change request must be claimed by you before reviewing"),
  CATALOG_CHANGE_REQUEST_EMPTY_DIFF(
      "CATALOG_CHANGE_REQUEST_EMPTY_DIFF",
      400,
      "Change request must contain at least one valid field change"),
  CATALOG_CHANGE_REQUEST_REASON_REQUIRED(
      "CATALOG_CHANGE_REQUEST_REASON_REQUIRED", 400, "Change request reason is required"),
  CATALOG_EVENT_CANNOT_PAUSE_SALE(
      "CATALOG_EVENT_CANNOT_PAUSE_SALE",
      409,
      "Event cannot be paused in its current state or is already paused"),
  CATALOG_ORGANIZATION_SUSPENDED(
      "CATALOG_ORGANIZATION_SUSPENDED",
      403,
      "Organization is suspended and cannot create or submit events"),
  CATALOG_EVENT_CANNOT_RESUME_SALE(
      "CATALOG_EVENT_CANNOT_RESUME_SALE", 409, "Event sales are not currently paused"),
  CATALOG_EVENT_PAUSED_BY_ADMIN_FORBIDDEN(
      "CATALOG_EVENT_PAUSED_BY_ADMIN_FORBIDDEN",
      403,
      "Organization cannot resume sales that were paused by system admin"),
  CATALOG_MODERATION_REASON_REQUIRED(
      "CATALOG_MODERATION_REASON_REQUIRED",
      400,
      "Reason is required for sales pause or content removal"),
  CATALOG_MODERATION_INVALID_TARGET(
      "CATALOG_MODERATION_INVALID_TARGET", 400, "Invalid content removal target fields"),
  CATALOG_FEE_OVERRIDE_NOT_FOUND(
      "CATALOG_FEE_OVERRIDE_NOT_FOUND", 404, "Fee rate override not found"),
  CATALOG_FEE_OVERRIDE_ID_INVALID(
      "CATALOG_FEE_OVERRIDE_ID_INVALID",
      400,
      "Fee rate override ID must be a 24-character hex ObjectId"),
  CATALOG_FEE_OVERRIDE_DUPLICATE_ACTIVE(
      "CATALOG_FEE_OVERRIDE_DUPLICATE_ACTIVE",
      409,
      "An active fee rate override already exists for this scope and target"),
  CATALOG_EVENT_FEE_ALREADY_LOCKED(
      "CATALOG_EVENT_FEE_ALREADY_LOCKED",
      409,
      "Cannot modify event fee override after the event has been approved and locked"),
  CATALOG_FEE_RATE_OUT_OF_RANGE(
      "CATALOG_FEE_RATE_OUT_OF_RANGE", 400, "Fee rate basis points must be between 0 and 10000"),
  CATALOG_INVALID_EFFECTIVE_DATE_RANGE(
      "CATALOG_INVALID_EFFECTIVE_DATE_RANGE",
      400,
      "Effective to timestamp must be after effective from timestamp"),
  CATALOG_SYSTEM_PARAMETER_OUT_OF_RANGE(
      "CATALOG_SYSTEM_PARAMETER_OUT_OF_RANGE",
      400,
      "System parameter value is outside the permitted range"),
  CATALOG_REFUND_REQUEST_ID_INVALID(
      "CATALOG_REFUND_REQUEST_ID_INVALID", 400, "Refund request ID must be a canonical UUID"),
  CATALOG_REFUND_REQUEST_NOT_FOUND(
      "CATALOG_REFUND_REQUEST_NOT_FOUND", 404, "Refund request not found"),
  CATALOG_REFUND_REQUEST_SCOPE_INVALID(
      "CATALOG_REFUND_REQUEST_SCOPE_INVALID",
      400,
      "scope EVENT takes no sessionIds; scope SESSIONS needs distinct session UUIDs"),
  CATALOG_REFUND_REQUEST_REASON_TYPE_INVALID(
      "CATALOG_REFUND_REQUEST_REASON_TYPE_INVALID",
      400,
      "reasonType is required; EVENT_CANCELLED needs scope EVENT, SESSION_CANCELLED scope SESSIONS"),
  CATALOG_REFUND_REQUEST_REASON_REQUIRED(
      "CATALOG_REFUND_REQUEST_REASON_REQUIRED",
      400,
      "Refund reason is required and at most 1000 characters"),
  CATALOG_REFUND_REQUEST_ANNOUNCEMENT_REQUIRED(
      "CATALOG_REFUND_REQUEST_ANNOUNCEMENT_REQUIRED",
      400,
      "Announcement to buyers is required and at most 5000 characters"),
  CATALOG_REFUND_REQUEST_SESSION_NOT_FOUND(
      "CATALOG_REFUND_REQUEST_SESSION_NOT_FOUND",
      404,
      "A requested session does not belong to this event"),
  CATALOG_REFUND_REQUEST_NO_SESSION(
      "CATALOG_REFUND_REQUEST_NO_SESSION", 409, "The event has no session to refund"),
  CATALOG_REFUND_REQUEST_EVENT_NOT_ELIGIBLE(
      "CATALOG_REFUND_REQUEST_EVENT_NOT_ELIGIBLE",
      409,
      "Only an approved, published or completed event can be refunded"),
  CATALOG_REFUND_REQUEST_SCOPE_CONFLICT(
      "CATALOG_REFUND_REQUEST_SCOPE_CONFLICT",
      409,
      "A session is already covered by an unfinished refund request"),
  CATALOG_REFUND_REQUEST_SETTLEMENT_PAID_OUT(
      "CATALOG_REFUND_REQUEST_SETTLEMENT_PAID_OUT",
      409,
      "The event settlement has a payout; organizer refunds are no longer accepted"),
  CATALOG_REFUND_REQUEST_STATUS_INVALID(
      "CATALOG_REFUND_REQUEST_STATUS_INVALID",
      409,
      "Only a refund request waiting for approval can be approved or rejected"),
  CATALOG_REFUND_REQUEST_REJECTION_REASON_REQUIRED(
      "CATALOG_REFUND_REQUEST_REJECTION_REASON_REQUIRED",
      400,
      "Rejection reason is required and at most 1000 characters"),
  CATALOG_REFUND_REQUEST_NOTE_TOO_LONG(
      "CATALOG_REFUND_REQUEST_NOTE_TOO_LONG", 400, "Approval note is at most 1000 characters"),
  CATALOG_ANALYTICS_UNAVAILABLE(
      "CATALOG_ANALYTICS_UNAVAILABLE",
      503,
      "Settlement status cannot be verified right now, please retry"),
  CATALOG_BOOKING_UNAVAILABLE(
      "CATALOG_BOOKING_UNAVAILABLE", 503, "Sales figures cannot be read right now, please retry"),

  // Notification service
  NOTIFICATION_ID_INVALID(
      "NOTIFICATION_ID_INVALID", 400, "Notification ID must be a canonical UUID"),
  NOTIFICATION_NOT_FOUND("NOTIFICATION_NOT_FOUND", 404, "Notification not found"),
  NOTIFICATION_READ_VALUE_INVALID(
      "NOTIFICATION_READ_VALUE_INVALID", 400, "read must be true when it is sent"),
  NOTIFICATION_ORDER_ID_INVALID(
      "NOTIFICATION_ORDER_ID_INVALID", 400, "Order ID must be a canonical UUID"),
  NOTIFICATION_ORDER_NOT_FOUND("NOTIFICATION_ORDER_NOT_FOUND", 404, "Order not found"),
  NOTIFICATION_ORDER_ACCESS_DENIED(
      "NOTIFICATION_ORDER_ACCESS_DENIED", 403, "Order belongs to another account"),
  NOTIFICATION_ORDER_NOT_PAID(
      "NOTIFICATION_ORDER_NOT_PAID", 409, "Only a paid order has tickets to send"),
  NOTIFICATION_TICKETS_NOT_ISSUED(
      "NOTIFICATION_TICKETS_NOT_ISSUED",
      409,
      "Tickets of the order are not issued yet, please retry shortly"),
  NOTIFICATION_TICKET_EMAIL_RATE_LIMITED(
      "NOTIFICATION_TICKET_EMAIL_RATE_LIMITED",
      429,
      "Ticket email was requested too often, please retry later"),
  NOTIFICATION_BOOKING_UNAVAILABLE(
      "NOTIFICATION_BOOKING_UNAVAILABLE",
      503,
      "Order owner cannot be verified right now, please retry"),
  NOTIFICATION_IDENTITY_UNAVAILABLE(
      "NOTIFICATION_IDENTITY_UNAVAILABLE",
      503,
      "Organization access cannot be verified right now, please retry"),
  NOTIFICATION_EVENT_ID_INVALID(
      "NOTIFICATION_EVENT_ID_INVALID", 400, "Event ID must be a canonical UUID"),
  NOTIFICATION_BROADCAST_ID_INVALID(
      "NOTIFICATION_BROADCAST_ID_INVALID", 400, "Broadcast ID must be a canonical UUID"),
  NOTIFICATION_BROADCAST_NOT_FOUND(
      "NOTIFICATION_BROADCAST_NOT_FOUND", 404, "Broadcast not found for this event"),
  NOTIFICATION_BROADCAST_SESSION_ID_INVALID(
      "NOTIFICATION_BROADCAST_SESSION_ID_INVALID", 400, "sessionId must be a canonical UUID"),
  NOTIFICATION_BROADCAST_SESSION_NOT_FOUND(
      "NOTIFICATION_BROADCAST_SESSION_NOT_FOUND",
      422,
      "sessionId does not belong to this event or has no buyers"),
  NOTIFICATION_BROADCAST_CHANNEL_INVALID(
      "NOTIFICATION_BROADCAST_CHANNEL_INVALID", 400, "channel must be EMAIL or SMS"),
  NOTIFICATION_BROADCAST_TITLE_INVALID(
      "NOTIFICATION_BROADCAST_TITLE_INVALID", 400, "title is required and at most 255 characters"),
  NOTIFICATION_BROADCAST_CONTENT_INVALID(
      "NOTIFICATION_BROADCAST_CONTENT_INVALID",
      400,
      "content is required and at most 5000 characters"),
  NOTIFICATION_BROADCAST_SCHEDULE_INVALID(
      "NOTIFICATION_BROADCAST_SCHEDULE_INVALID",
      400,
      "scheduledAt must be at least one minute and at most one year in the future"),
  NOTIFICATION_BROADCAST_NO_RECIPIENTS(
      "NOTIFICATION_BROADCAST_NO_RECIPIENTS", 422, "No buyer matches this broadcast"),
  NOTIFICATION_BROADCAST_ALREADY_STARTED(
      "NOTIFICATION_BROADCAST_ALREADY_STARTED",
      409,
      "Broadcast already started or finished and can no longer be cancelled"),

  // Ticketing: check-in and attendee exports
  CHECKIN_ACCESS_DENIED(
      "CHECKIN_ACCESS_DENIED", 403, "Account has no check-in permission for this event"),
  CHECKIN_SESSION_UNAVAILABLE(
      "CHECKIN_SESSION_UNAVAILABLE", 409, "Session is not open for check-in"),
  CHECKIN_SCAN_ID_INVALID("CHECKIN_SCAN_ID_INVALID", 400, "scanId must be a canonical UUID"),
  CHECKIN_BATCH_TOO_LARGE(
      "CHECKIN_BATCH_TOO_LARGE", 400, "Scan batch must contain between 1 and 200 scans"),
  CHECKIN_TICKET_ID_REQUIRED(
      "CHECKIN_TICKET_ID_REQUIRED", 400, "ticketId is required for manual check-in"),
  TICKET_IDENTITY_UNAVAILABLE(
      "TICKET_IDENTITY_UNAVAILABLE", 503, "Check-in permission cannot be verified right now"),
  TICKET_EXPORT_NOT_FOUND("TICKET_EXPORT_NOT_FOUND", 404, "Attendee export job not found"),
  TICKET_EXPORT_STORAGE_UNAVAILABLE(
      "TICKET_EXPORT_STORAGE_UNAVAILABLE", 503, "Export file storage is unavailable"),

  // Booking: buyer cancellations and refund batches
  BOOKING_CANCELLATION_NOT_FOUND(
      "BOOKING_CANCELLATION_NOT_FOUND", 404, "Order does not have a cancellation"),
  BOOKING_CANCELLATION_REJECTED(
      "BOOKING_CANCELLATION_REJECTED",
      422,
      "Order cannot be cancelled under its policy or ticket state"),
  BOOKING_CANCELLATION_EXISTS(
      "BOOKING_CANCELLATION_EXISTS",
      409,
      "Order cancellation already exists with another idempotency key"),
  BOOKING_TICKETING_UNAVAILABLE(
      "BOOKING_TICKETING_UNAVAILABLE", 503, "Ticketing cannot verify or lock tickets right now"),
  BOOKING_REFUND_BATCH_NOT_FOUND("BOOKING_REFUND_BATCH_NOT_FOUND", 404, "Refund batch not found"),
  BOOKING_REFUND_BATCH_ITEM_NOT_FOUND(
      "BOOKING_REFUND_BATCH_ITEM_NOT_FOUND", 404, "Refund batch item not found"),
  BOOKING_REFUND_ITEM_NOT_RETRYABLE(
      "BOOKING_REFUND_ITEM_NOT_RETRYABLE", 409, "Only ACTION_REQUIRED refund items can be retried"),

  // Analytics: admin settlements and debts
  ANALYTICS_SETTLEMENT_NOT_APPROVABLE(
      "ANALYTICS_SETTLEMENT_NOT_APPROVABLE",
      409,
      "Settlement cannot be approved in its current state or has active holds"),
  ANALYTICS_SETTLEMENT_HAS_PENDING_REFUNDS(
      "ANALYTICS_SETTLEMENT_HAS_PENDING_REFUNDS",
      409,
      "Settlement has pending cancellations or refunds"),
  ANALYTICS_SETTLEMENT_PAYOUT_NOT_ALLOWED(
      "ANALYTICS_SETTLEMENT_PAYOUT_NOT_ALLOWED",
      409,
      "Settlement is not approved or still has active holds"),
  ANALYTICS_SETTLEMENT_PAYOUT_EXCEEDS_DUE(
      "ANALYTICS_SETTLEMENT_PAYOUT_EXCEEDS_DUE",
      409,
      "Total payout amount cannot exceed remaining payout amount"),
  ANALYTICS_SETTLEMENT_PAYOUT_REF_TAKEN(
      "ANALYTICS_SETTLEMENT_PAYOUT_REF_TAKEN",
      409,
      "This bank transaction reference was already recorded"),
  ANALYTICS_SETTLEMENT_HOLD_NOT_FOUND(
      "ANALYTICS_SETTLEMENT_HOLD_NOT_FOUND", 404, "Settlement hold not found"),
  ANALYTICS_SETTLEMENT_HOLD_ALREADY_RELEASED(
      "ANALYTICS_SETTLEMENT_HOLD_ALREADY_RELEASED", 409, "Settlement hold was already released"),
  ANALYTICS_SETTLEMENT_EXPORT_UNAVAILABLE(
      "ANALYTICS_SETTLEMENT_EXPORT_UNAVAILABLE", 503, "Settlement export storage is unavailable"),
  ANALYTICS_DEBT_PAYMENT_NOT_FOUND(
      "ANALYTICS_DEBT_PAYMENT_NOT_FOUND", 404, "Debt payment not found"),
  ANALYTICS_DEBT_PAYMENT_NOT_PENDING(
      "ANALYTICS_DEBT_PAYMENT_NOT_PENDING",
      409,
      "Only PENDING_VERIFICATION payments can be verified or rejected"),
  ANALYTICS_DEBT_PAYMENT_REJECT_REASON_REQUIRED(
      "ANALYTICS_DEBT_PAYMENT_REJECT_REASON_REQUIRED", 400, "Rejection reason is required"),
  ANALYTICS_BOOKING_UNAVAILABLE(
      "ANALYTICS_BOOKING_UNAVAILABLE", 503, "Booking refund status cannot be verified right now"),
  ANALYTICS_CATALOG_UNAVAILABLE(
      "ANALYTICS_CATALOG_UNAVAILABLE", 503, "Catalog refund status cannot be verified right now");

  private final String code;
  private final int status;
  private final String message;

  ErrorCode(String code, int status, String message) {
    this.code = code;
    this.status = status;
    this.message = message;
  }

  /** Resolves a Bean Validation message, which must be the name of a constant, to its code. */
  public static Optional<ErrorCode> fromName(String name) {
    for (ErrorCode errorCode : values()) {
      if (errorCode.name().equals(name)) {
        return Optional.of(errorCode);
      }
    }
    return Optional.empty();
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
