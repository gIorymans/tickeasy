package com.tickeasy.common.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Single response envelope of every REST endpoint, for both success and failure. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonInclude(JsonInclude.Include.NON_NULL)
public class ApiResponse<T> {
  private boolean success;
  private int status;
  private String code;
  private String message;
  private T data;

  /** Machine-readable facts about a failure; absent on success and on failures without any. */
  private List<Map<String, Object>> details;

  /** UTC instant, serialized as ISO 8601 (for example {@code 2026-09-24T10:00:00Z}). */
  @Builder.Default private Instant timestamp = Instant.now();

  public static <T> ApiResponse<T> success(T data) {
    return success(data, "Request successful");
  }

  public static <T> ApiResponse<T> success(T data, String message) {
    return ApiResponse.<T>builder()
        .success(true)
        .status(200)
        .code("SUCCESS")
        .message(message)
        .data(data)
        .build();
  }

  /** Envelope for a created resource; pair it with HTTP 201 and a Location header. */
  public static <T> ApiResponse<T> created(T data) {
    return ApiResponse.<T>builder()
        .success(true)
        .status(201)
        .code("SUCCESS")
        .message("Resource created")
        .data(data)
        .build();
  }

  public static <T> ApiResponse<T> error(int status, String code, String message) {
    return ApiResponse.<T>builder()
        .success(false)
        .status(status)
        .code(code)
        .message(message)
        .build();
  }

  public static <T> ApiResponse<T> error(
      int status, String code, String message, List<Map<String, Object>> details) {
    return ApiResponse.<T>builder()
        .success(false)
        .status(status)
        .code(code)
        .message(message)
        .details(details)
        .build();
  }

  public static <T> ApiResponse<T> error(ErrorCode errorCode) {
    return error(errorCode.getStatus(), errorCode.getCode(), errorCode.getMessage());
  }
}
