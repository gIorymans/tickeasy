package com.tickeasy.gateway.exception;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ResourceNotFoundException;
import com.tickeasy.common.exception.UnauthorizedException;
import java.net.ConnectException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.web.reactive.error.ErrorWebExceptionHandler;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.support.WebExchangeBindException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.ServerWebInputException;
import reactor.core.publisher.Mono;

@Slf4j
@Component
@Order(-1)
@RequiredArgsConstructor
public class GatewayExceptionHandler implements ErrorWebExceptionHandler {

  private final ObjectMapper objectMapper;

  @Override
  public Mono<Void> handle(ServerWebExchange exchange, Throwable ex) {
    if (exchange.getResponse().isCommitted()) {
      return Mono.error(ex);
    }

    HttpStatus status = HttpStatus.INTERNAL_SERVER_ERROR;
    ErrorCode errorCode = ErrorCode.INTERNAL_ERROR;
    String message = ex.getMessage();

    // 1. Phân loại lỗi
    if (ex instanceof UnauthorizedException unauthEx) {
      status = HttpStatus.UNAUTHORIZED;
      errorCode = unauthEx.getErrorCode();
      message = unauthEx.getMessage();
    } else if (ex instanceof BusinessException bizEx) {
      status = HttpStatus.valueOf(bizEx.getErrorCode().getStatus());
      errorCode = bizEx.getErrorCode();
      message = bizEx.getMessage();
    } else if (ex instanceof ResourceNotFoundException notFoundEx) {
      status = HttpStatus.NOT_FOUND;
      errorCode = notFoundEx.getErrorCode();
      message = notFoundEx.getMessage();
    } else if (ex instanceof WebExchangeBindException bindEx) {
      // Constraint messages carry the ErrorCode name, as in the servlet services.
      FieldError fieldError = bindEx.getFieldError();
      errorCode = resolveErrorCode(fieldError == null ? null : fieldError.getDefaultMessage());
      status = HttpStatus.valueOf(errorCode.getStatus());
      message =
          errorCode == ErrorCode.VALIDATION_ERROR && fieldError != null
              ? "Invalid value for field " + fieldError.getField()
              : errorCode.getMessage();
    } else if (ex instanceof ServerWebInputException) {
      errorCode = ErrorCode.MALFORMED_REQUEST;
      status = HttpStatus.valueOf(errorCode.getStatus());
      message = errorCode.getMessage();
    } else if (ex instanceof ResponseStatusException responseStatusEx) {
      status = HttpStatus.valueOf(responseStatusEx.getStatusCode().value());
      if (status == HttpStatus.NOT_FOUND) {
        errorCode = ErrorCode.RESOURCE_NOT_FOUND;
        message = "API endpoint not found on Gateway";
      } else if (status == HttpStatus.SERVICE_UNAVAILABLE) {
        errorCode = ErrorCode.INTERNAL_ERROR;
        message = "Downstream service is currently unavailable";
      }
    } else if (isDownstreamConnectFailure(ex)) {
      // Netty raises ConnectException (refused or connect timeout) when the routed service is down.
      log.warn(
          "Downstream service unreachable for {}: {}",
          exchange.getRequest().getPath(),
          ex.getMessage());
      status = HttpStatus.SERVICE_UNAVAILABLE;
      message = "Downstream service is currently unavailable";
    } else {
      log.error("Unhandled exception in API Gateway: ", ex);
      message = "Internal Server Error in Gateway";
    }

    exchange.getResponse().setStatusCode(status);
    exchange.getResponse().getHeaders().setContentType(MediaType.APPLICATION_JSON);

    ApiResponse<Void> responseDto = ApiResponse.error(status.value(), errorCode.getCode(), message);

    try {
      byte[] bytes = objectMapper.writeValueAsBytes(responseDto);
      DataBuffer buffer = exchange.getResponse().bufferFactory().wrap(bytes);
      return exchange.getResponse().writeWith(Mono.just(buffer));
    } catch (JsonProcessingException e) {
      log.error("Error serializing response: ", e);
      return Mono.error(e);
    }
  }

  private static boolean isDownstreamConnectFailure(Throwable ex) {
    for (Throwable cause = ex; cause != null; cause = cause.getCause()) {
      if (cause instanceof ConnectException) {
        return true;
      }
    }
    return false;
  }

  private static ErrorCode resolveErrorCode(String name) {
    if (name == null) {
      return ErrorCode.VALIDATION_ERROR;
    }
    try {
      return ErrorCode.valueOf(name);
    } catch (IllegalArgumentException e) {
      return ErrorCode.VALIDATION_ERROR;
    }
  }
}
