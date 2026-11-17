package com.tickeasy.catalog.exception;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;

/** Stable business failures of the admin featured-event APIs. */
public class FeaturedEventException extends BusinessException {
  public FeaturedEventException(ErrorCode errorCode) {
    super(errorCode);
  }
}
