package com.tickeasy.common.exception;

public enum ErrorCode {
    RESOURCE_NOT_FOUND("ERR_NOT_FOUND", 404, "Resource not found"),
    UNAUTHORIZED("ERR_UNAUTHORIZED", 401, "Unauthorized"),
    FORBIDDEN("ERR_FORBIDDEN", 403, "Access denied"),
    VALIDATION_ERROR("ERR_VALIDATION", 400, "Validation error"),
    BUSINESS_ERROR("ERR_BUSINESS", 400, "Business error"),
    INTERNAL_ERROR("ERR_INTERNAL", 500, "Internal server error"),
    KAFKA_PUBLISH_ERROR("ERR_KAFKA_PUBLISH", 500, "Failed to publish event to Kafka"),
    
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
