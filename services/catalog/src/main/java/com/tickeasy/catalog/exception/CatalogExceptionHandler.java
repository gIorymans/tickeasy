package com.tickeasy.catalog.exception;

import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.exception.ErrorCode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.dao.TransientDataAccessException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * Failures specific to Catalog persistence. Ordered ahead of the shared handler, whose catch-all
 * would otherwise turn them into internal errors.
 */
@RestControllerAdvice
@Order(Ordered.HIGHEST_PRECEDENCE + 1)
@Slf4j
public class CatalogExceptionHandler {

  /** A write conflict raised by MongoDB when a transaction commits is retryable by the client. */
  @ExceptionHandler(TransientDataAccessException.class)
  public ResponseEntity<ApiResponse<Void>> handleWriteConflict(TransientDataAccessException ex) {
    log.warn("Catalog write conflict", ex);
    ErrorCode code = ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE;
    return ResponseEntity.status(code.getStatus())
        .body(ApiResponse.error(code.getStatus(), code.getCode(), code.getMessage()));
  }
}
