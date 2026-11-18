package com.tickeasy.common.exception;

import java.util.List;
import java.util.Map;

public class BusinessException extends RuntimeException {
  private final ErrorCode errorCode;
  private final List<Map<String, Object>> details;

  public BusinessException(ErrorCode errorCode) {
    this(errorCode, errorCode.getMessage(), null);
  }

  public BusinessException(ErrorCode errorCode, String message) {
    this(errorCode, message, null);
  }

  /** Failure that also tells the client which resource caused it, in the envelope's details. */
  public BusinessException(ErrorCode errorCode, String message, List<Map<String, Object>> details) {
    super(message);
    this.errorCode = errorCode;
    this.details = details;
  }

  public ErrorCode getErrorCode() {
    return errorCode;
  }

  /** Null when the failure carries no details. */
  public List<Map<String, Object>> getDetails() {
    return details;
  }
}
