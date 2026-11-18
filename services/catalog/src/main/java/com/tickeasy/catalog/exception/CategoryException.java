package com.tickeasy.catalog.exception;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;

/** Stable business failures of the admin category APIs. */
public class CategoryException extends BusinessException {
  public CategoryException(ErrorCode errorCode) {
    super(errorCode);
  }
}
