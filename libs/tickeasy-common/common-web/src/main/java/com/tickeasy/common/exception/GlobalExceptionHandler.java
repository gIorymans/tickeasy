package com.tickeasy.common.exception;

import com.fasterxml.jackson.databind.exc.UnrecognizedPropertyException;
import com.tickeasy.common.dto.ApiResponse;
import jakarta.validation.ConstraintViolationException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.BindException;
import org.springframework.validation.FieldError;
import org.springframework.validation.ObjectError;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * The only translator from exceptions to {@link ApiResponse}. Every failure maps to its own {@link
 * ErrorCode}; Bean Validation messages must be ErrorCode constant names.
 */
@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

  private record Violation(String field, String message) {}

  /** Business failures, including not-found, unauthorized and forbidden subclasses. */
  @ExceptionHandler(BusinessException.class)
  public ResponseEntity<ApiResponse<Void>> handleBusinessException(BusinessException ex) {
    ErrorCode errorCode = ex.getErrorCode();
    String message =
        errorCode == ErrorCode.STORAGE_ERROR ? errorCode.getMessage() : ex.getMessage();
    ApiResponse<Void> body =
        ApiResponse.error(errorCode.getStatus(), errorCode.getCode(), message, ex.getDetails());
    return ResponseEntity.status(errorCode.getStatus()).body(body);
  }

  /** {@code @Valid} body or query object; also covers binding failures such as {@code page=abc}. */
  @ExceptionHandler(BindException.class)
  public ResponseEntity<ApiResponse<Void>> handleBindException(BindException ex) {
    List<ObjectError> errors = ex.getBindingResult().getAllErrors();
    FieldError mismatch =
        errors.stream()
            .filter(FieldError.class::isInstance)
            .map(FieldError.class::cast)
            .filter(FieldError::isBindingFailure)
            .min(Comparator.comparing(FieldError::getField))
            .orElse(null);
    if (mismatch != null) {
      return parameterTypeInvalid(mismatch.getField());
    }
    return violations(
        errors.stream()
            .map(
                error ->
                    new Violation(
                        error instanceof FieldError field
                            ? field.getField()
                            : error.getObjectName(),
                        error.getDefaultMessage()))
            .toList());
  }

  /** Constraints placed directly on {@code @PathVariable} / {@code @RequestParam} arguments. */
  @ExceptionHandler(HandlerMethodValidationException.class)
  public ResponseEntity<ApiResponse<Void>> handleMethodValidation(
      HandlerMethodValidationException ex) {
    List<Violation> found = new ArrayList<>();
    ex.getParameterValidationResults()
        .forEach(
            result ->
                result
                    .getResolvableErrors()
                    .forEach(
                        error ->
                            found.add(
                                new Violation(
                                    result.getMethodParameter().getParameterName(),
                                    error.getDefaultMessage()))));
    return violations(found);
  }

  /** Constraints reported by a {@code @Validated} bean outside the web binding. */
  @ExceptionHandler(ConstraintViolationException.class)
  public ResponseEntity<ApiResponse<Void>> handleConstraintViolation(
      ConstraintViolationException ex) {
    return violations(
        ex.getConstraintViolations().stream()
            .map(v -> new Violation(v.getPropertyPath().toString(), v.getMessage()))
            .toList());
  }

  @ExceptionHandler(HttpMessageNotReadableException.class)
  public ResponseEntity<ApiResponse<Void>> handleUnreadableBody(
      HttpMessageNotReadableException ex) {
    if (ex.getCause() instanceof UnrecognizedPropertyException unknown) {
      ErrorCode code = ErrorCode.REQUEST_BODY_UNKNOWN_FIELD;
      return respond(
          code.getStatus(),
          code.getCode(),
          "Field '" + unknown.getPropertyName() + "' is not allowed");
    }
    return respond(ErrorCode.REQUEST_BODY_INVALID);
  }

  @ExceptionHandler(MethodArgumentTypeMismatchException.class)
  public ResponseEntity<ApiResponse<Void>> handleTypeMismatch(
      MethodArgumentTypeMismatchException ex) {
    return parameterTypeInvalid(ex.getName());
  }

  @ExceptionHandler(MissingServletRequestParameterException.class)
  public ResponseEntity<ApiResponse<Void>> handleMissingParameter(
      MissingServletRequestParameterException ex) {
    ErrorCode code = ErrorCode.REQUEST_PARAMETER_REQUIRED;
    return respond(
        code.getStatus(), code.getCode(), "Parameter '" + ex.getParameterName() + "' is required");
  }

  @ExceptionHandler(MissingServletRequestPartException.class)
  public ResponseEntity<ApiResponse<Void>> handleMissingPart(
      MissingServletRequestPartException ex) {
    ErrorCode code = ErrorCode.REQUEST_PART_REQUIRED;
    return respond(
        code.getStatus(), code.getCode(), "Part '" + ex.getRequestPartName() + "' is required");
  }

  @ExceptionHandler(MaxUploadSizeExceededException.class)
  public ResponseEntity<ApiResponse<Void>> handleUploadTooLarge(MaxUploadSizeExceededException ex) {
    return respond(ErrorCode.UPLOAD_TOO_LARGE);
  }

  /** A multipart endpoint called with another content type, or an unreadable multipart body. */
  @ExceptionHandler(MultipartException.class)
  public ResponseEntity<ApiResponse<Void>> handleMultipart(MultipartException ex) {
    return respond(ErrorCode.UNSUPPORTED_MEDIA_TYPE);
  }

  @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
  public ResponseEntity<ApiResponse<Void>> handleMethodNotAllowed(
      HttpRequestMethodNotSupportedException ex) {
    return respond(ErrorCode.METHOD_NOT_ALLOWED);
  }

  @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
  public ResponseEntity<ApiResponse<Void>> handleUnsupportedMediaType(
      HttpMediaTypeNotSupportedException ex) {
    return respond(ErrorCode.UNSUPPORTED_MEDIA_TYPE);
  }

  @ExceptionHandler(NoResourceFoundException.class)
  public ResponseEntity<ApiResponse<Void>> handleNoResource(NoResourceFoundException ex) {
    return respond(ErrorCode.RESOURCE_NOT_FOUND);
  }

  /** System failure: logged with its stack trace, never described to the client. */
  @ExceptionHandler(Exception.class)
  public ResponseEntity<ApiResponse<Void>> handleGeneralException(Exception ex) {
    log.error("Unhandled exception", ex);
    return respond(ErrorCode.INTERNAL_ERROR);
  }

  /**
   * Picks one violation deterministically (field name, then {@code *_REQUIRED} first) because
   * validation providers do not guarantee order, and maps its message to an ErrorCode.
   */
  private ResponseEntity<ApiResponse<Void>> violations(List<Violation> violations) {
    String message =
        violations.stream()
            .sorted(
                Comparator.comparing(
                        Violation::field, Comparator.nullsLast(Comparator.naturalOrder()))
                    .thenComparingInt(
                        v -> v.message() != null && v.message().endsWith("_REQUIRED") ? 0 : 1)
                    .thenComparing(
                        Violation::message, Comparator.nullsLast(Comparator.naturalOrder())))
            .map(Violation::message)
            .filter(Objects::nonNull)
            .findFirst()
            .orElse(ErrorCode.VALIDATION_ERROR.name());
    return ErrorCode.fromName(message)
        .map(this::respond)
        .orElseGet(
            () ->
                respond(
                    ErrorCode.VALIDATION_ERROR.getStatus(),
                    ErrorCode.VALIDATION_ERROR.getCode(),
                    message));
  }

  private ResponseEntity<ApiResponse<Void>> parameterTypeInvalid(String parameter) {
    ErrorCode code = ErrorCode.REQUEST_PARAMETER_TYPE_INVALID;
    return respond(
        code.getStatus(), code.getCode(), "Parameter '" + parameter + "' has an invalid value");
  }

  private ResponseEntity<ApiResponse<Void>> respond(ErrorCode code) {
    return respond(code.getStatus(), code.getCode(), code.getMessage());
  }

  private ResponseEntity<ApiResponse<Void>> respond(int status, String code, String message) {
    return ResponseEntity.status(status).body(ApiResponse.error(status, code, message));
  }
}
