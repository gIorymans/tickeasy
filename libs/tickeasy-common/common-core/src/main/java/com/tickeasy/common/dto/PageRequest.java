package com.tickeasy.common.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Zero-based pagination query shared by every list endpoint ({@code ?page=0&size=20}). */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class PageRequest {
  public static final int DEFAULT_SIZE = 20;
  public static final int MAX_SIZE = 100;

  @Min(value = 0, message = "INVALID_PAGE_INDEX")
  private int page = 0;

  @Min(value = 1, message = "INVALID_PAGE_SIZE")
  @Max(value = MAX_SIZE, message = "INVALID_PAGE_SIZE")
  private int size = DEFAULT_SIZE;
}
