package com.tickeasy.common.exception;

import com.tickeasy.common.dto.ApiResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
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

    String enumKey = ex.getBindingResult().getFieldError().getDefaultMessage();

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

  /** Body missing, not JSON, or with a value of the wrong type (e.g. text for a number). */
  @ExceptionHandler(HttpMessageNotReadableException.class)
  public ResponseEntity<ApiResponse<Void>> handleUnreadableMessage(
      HttpMessageNotReadableException ex) {
    return ResponseEntity.status(ErrorCode.MALFORMED_REQUEST.getStatus())
        .body(ApiResponse.error(ErrorCode.MALFORMED_REQUEST));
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
