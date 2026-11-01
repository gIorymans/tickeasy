package com.tickeasy.catalog.exception;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;

/** Stable business failures for organization event APIs. */
public class EventException extends BusinessException {
  public EventException(ErrorCode errorCode) {
    super(errorCode);
  }
}
