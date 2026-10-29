package com.tickeasy.catalog.exception;

import com.tickeasy.catalog.controller.EventConfigurationController;
import com.tickeasy.catalog.controller.EventController;
import com.tickeasy.catalog.controller.EventPolicyController;
import com.tickeasy.catalog.controller.GroupDiscountController;
import com.tickeasy.catalog.controller.SeatMapDuplicateController;
import com.tickeasy.catalog.controller.TicketTypeController;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import java.util.List;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

/** Standard error envelopes for the six new APIs without changing legacy clients. */
@RestControllerAdvice(
    assignableTypes = {
      EventController.class,
      SeatMapDuplicateController.class,
      EventConfigurationController.class,
      TicketTypeController.class,
      GroupDiscountController.class,
      EventPolicyController.class
    })
@Order(Ordered.HIGHEST_PRECEDENCE)
@Slf4j
public class EventApiExceptionHandler {
  public record Failure(Error error) {}

  public record Error(String code, String message, List<Object> details) {}

  /** Converts stable business failures; internal exception details are never returned. */
  @ExceptionHandler(BusinessException.class)
  public ResponseEntity<Failure> business(BusinessException exception) {
    return failure(exception.getErrorCode());
  }

  /** Handles absent or malformed JSON and malformed query values. */
  @ExceptionHandler({
    HttpMessageNotReadableException.class,
    MethodArgumentTypeMismatchException.class
  })
  public ResponseEntity<Failure> input(Exception exception) {
    return failure(ErrorCode.CATALOG_REQUEST_BODY_INVALID);
  }

  /** Rejects malformed multipart uploads using the same stable validation envelope. */
  @ExceptionHandler({
    org.springframework.web.multipart.MultipartException.class,
    org.springframework.web.multipart.support.MissingServletRequestPartException.class
  })
  public ResponseEntity<Failure> multipart(Exception exception) {
    return failure(ErrorCode.CATALOG_BANNER_INVALID);
  }

  /** Surfaces transaction write conflicts as a retryable parent revision conflict. */
  @ExceptionHandler(org.springframework.dao.TransientDataAccessException.class)
  public ResponseEntity<Failure> concurrent(Exception exception) {
    return failure(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE);
  }

  /** Uses deterministic field ordering for DTO constraint failures. */
  @ExceptionHandler(MethodArgumentNotValidException.class)
  public ResponseEntity<Failure> validation(MethodArgumentNotValidException exception) {
    var errors =
        exception.getBindingResult().getFieldErrors().stream()
            .sorted(
                java.util.Comparator.comparing(org.springframework.validation.FieldError::getField))
            .toList();
    ErrorCode code = ErrorCode.CATALOG_REQUEST_BODY_INVALID;
    if (!errors.isEmpty()) {
      try {
        code = ErrorCode.valueOf(errors.getFirst().getDefaultMessage());
      } catch (IllegalArgumentException ignored) {
        code = ErrorCode.CATALOG_REQUEST_BODY_INVALID;
      }
    }
    return failure(code);
  }

  /** Logs system failures with the tracing MDC; exposes only a generic stable code. */
  @ExceptionHandler(Exception.class)
  public ResponseEntity<Failure> system(Exception exception) {
    log.error("Catalog content request failed", exception);
    return failure(ErrorCode.INTERNAL_ERROR);
  }

  private ResponseEntity<Failure> failure(ErrorCode code) {
    return ResponseEntity.status(code.getStatus())
        .body(new Failure(new Error(code.getCode(), code.getMessage(), List.of())));
  }
}
