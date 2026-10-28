package com.tickeasy.catalog.exception;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;

/** Business error raised while validating or changing a seat-map template. */
public class SeatMapException extends BusinessException {
  public SeatMapException(String message) {
    super(ErrorCode.BUSINESS_ERROR, message);
  }
}
