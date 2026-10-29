package com.tickeasy.catalog.exception;

import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.exception.ErrorCode;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Handles Catalog request-body failures before the shared fallback handler. */
@RestControllerAdvice(basePackages = "com.tickeasy.catalog.controller")
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class CatalogExceptionHandler {
  /** Returns a stable input-error code without exposing JSON parser internals. */
  @ExceptionHandler(HttpMessageNotReadableException.class)
  public ResponseEntity<ApiResponse<Void>> handleUnreadableBody(
      HttpMessageNotReadableException ex) {
    ErrorCode code = ErrorCode.CATALOG_REQUEST_BODY_INVALID;
    return ResponseEntity.status(code.getStatus()).body(ApiResponse.error(code));
  }
}
