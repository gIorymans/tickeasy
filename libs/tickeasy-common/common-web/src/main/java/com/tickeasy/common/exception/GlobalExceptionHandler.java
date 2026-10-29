package com.tickeasy.common.exception;

import com.tickeasy.common.dto.ApiResponse;
import java.util.Comparator;
import java.util.Objects;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class GlobalExceptionHandler {

  @ExceptionHandler(BusinessException.class)
  public ResponseEntity<ApiResponse<Void>> handleBusinessException(BusinessException ex) {
    ErrorCode errorCode = ex.getErrorCode();
    String message =
        errorCode == ErrorCode.STORAGE_ERROR ? errorCode.getMessage() : ex.getMessage();
    ApiResponse<Void> response =
        ApiResponse.error(errorCode.getStatus(), errorCode.getCode(), message);
    return ResponseEntity.status(errorCode.getStatus()).body(response);
  }

  @ExceptionHandler(ResourceNotFoundException.class)
  public ResponseEntity<ApiResponse<Void>> handleResourceNotFoundException(
      ResourceNotFoundException ex) {
    ErrorCode errorCode = ex.getErrorCode();
    ApiResponse<Void> response =
        ApiResponse.error(errorCode.getStatus(), errorCode.getCode(), ex.getMessage());
    return ResponseEntity.status(errorCode.getStatus()).body(response);
  }

  @ExceptionHandler(UnauthorizedException.class)
  public ResponseEntity<ApiResponse<Void>> handleUnauthorizedException(UnauthorizedException ex) {
    ErrorCode errorCode = ex.getErrorCode();
    ApiResponse<Void> response =
        ApiResponse.error(errorCode.getStatus(), errorCode.getCode(), ex.getMessage());
    return ResponseEntity.status(errorCode.getStatus()).body(response);
  }

  @ExceptionHandler(MethodArgumentNotValidException.class)
  public ResponseEntity<ApiResponse<Void>> handleValidationException(
      MethodArgumentNotValidException ex) {

    // Validation providers do not guarantee violation order; keep the selected code stable.
    String enumKey =
        ex.getBindingResult().getFieldErrors().stream()
            .sorted(
                Comparator.comparing(FieldError::getField)
                    .thenComparingInt(
                        error ->
                            error.getDefaultMessage() != null
                                    && error.getDefaultMessage().endsWith("_REQUIRED")
                                ? 0
                                : 1)
                    .thenComparing(
                        FieldError::getDefaultMessage,
                        Comparator.nullsLast(Comparator.naturalOrder())))
            .map(FieldError::getDefaultMessage)
            .filter(Objects::nonNull)
            .findFirst()
            .orElse(ErrorCode.VALIDATION_ERROR.name());

    ErrorCode errorCode = ErrorCode.VALIDATION_ERROR;

    try {
      errorCode = ErrorCode.valueOf(enumKey);
    } catch (IllegalArgumentException e) {
      ApiResponse<Void> response =
          ApiResponse.error(
              ErrorCode.VALIDATION_ERROR.getStatus(),
              ErrorCode.VALIDATION_ERROR.getCode(),
              enumKey);
      return ResponseEntity.status(ErrorCode.VALIDATION_ERROR.getStatus()).body(response);
    }

    ApiResponse<Void> response = ApiResponse.error(errorCode);
    return ResponseEntity.status(errorCode.getStatus()).body(response);
  }

  /** Client-side input errors that are raised outside Bean Validation. */
  @ExceptionHandler(IllegalArgumentException.class)
  public ResponseEntity<ApiResponse<Void>> handleIllegalArgumentException(
      IllegalArgumentException ex) {
    ApiResponse<Void> response =
        ApiResponse.error(
            ErrorCode.VALIDATION_ERROR.getStatus(),
            ErrorCode.VALIDATION_ERROR.getCode(),
            ex.getMessage());
    return ResponseEntity.status(ErrorCode.VALIDATION_ERROR.getStatus()).body(response);
  }

  @ExceptionHandler(Exception.class)
  public ResponseEntity<ApiResponse<Void>> handleGeneralException(Exception ex) {
    ApiResponse<Void> response =
        ApiResponse.error(
            ErrorCode.INTERNAL_ERROR.getStatus(),
            ErrorCode.INTERNAL_ERROR.getCode(),
            ErrorCode.INTERNAL_ERROR.getMessage());
    return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(response);
  }
}
