package com.tickeasy.catalog.exception;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;

/** Business error raised while validating or changing a seat-map template. */
public class SeatMapException extends BusinessException {
  /** Creates a Catalog failure using its stable public code and default message. */
  public SeatMapException(ErrorCode errorCode) {
    super(errorCode);
  }
}
