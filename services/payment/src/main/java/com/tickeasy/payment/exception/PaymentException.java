package com.tickeasy.payment.exception;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;

/** Business failures of payment sessions and payment results; each cause has its own code. */
public class PaymentException extends BusinessException {
  public PaymentException(ErrorCode errorCode) {
    super(errorCode);
  }
}
