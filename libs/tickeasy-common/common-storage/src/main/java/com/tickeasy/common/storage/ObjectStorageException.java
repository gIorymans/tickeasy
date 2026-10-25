package com.tickeasy.common.storage;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;

public class ObjectStorageException extends BusinessException {

  /**
   * Storage failures are infrastructure failures. The original cause is retained for logs, but must
   * not be exposed to API clients by the web error handler.
   */
  public ObjectStorageException(String message, Throwable cause) {
    super(ErrorCode.STORAGE_ERROR, message);
    initCause(cause);
  }
}
