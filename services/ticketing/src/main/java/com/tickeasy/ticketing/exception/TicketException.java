package com.tickeasy.ticketing.exception;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;

/** Stable business failures of the buyer ticket APIs. */
public class TicketException extends BusinessException {
  public TicketException(ErrorCode errorCode) {
    super(errorCode);
  }
}
