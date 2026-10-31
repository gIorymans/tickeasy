package com.tickeasy.common.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.tickeasy.common.exception.ErrorCode;
import java.time.LocalDateTime;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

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

  @Builder.Default private LocalDateTime timestamp = LocalDateTime.now();

  public static <T> ApiResponse<T> success(T data) {
    return ApiResponse.<T>builder()
        .success(true)
        .status(200)
        .code("SUCCESS")
        .message("Request successful")
        .data(data)
        .build();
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

  /** Body of a {@code 201 Created} response. */
  public static <T> ApiResponse<T> created(T data, String message) {
    return ApiResponse.<T>builder()
        .success(true)
        .status(201)
        .code("SUCCESS")
        .message(message)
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

  public static <T> ApiResponse<T> error(ErrorCode errorCode) {
    return ApiResponse.<T>builder()
        .success(false)
        .status(errorCode.getStatus())
        .code(errorCode.getCode())
        .message(errorCode.getMessage())
        .build();
  }
}
