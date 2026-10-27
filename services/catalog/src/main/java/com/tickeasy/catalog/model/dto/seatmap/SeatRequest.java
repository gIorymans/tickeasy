package com.tickeasy.catalog.model.dto.seatmap;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** Request representation of one numbered seat. */
@Data
public class SeatRequest {
  @NotBlank(message = "VALIDATION_ERROR")
  @Size(max = 64, message = "VALIDATION_ERROR")
  private String zoneId;

  @NotBlank(message = "VALIDATION_ERROR")
  @Size(max = 32, message = "VALIDATION_ERROR")
  private String row;

  @NotNull(message = "VALIDATION_ERROR")
  @Positive(message = "VALIDATION_ERROR")
  private Integer col;

  @NotBlank(message = "VALIDATION_ERROR")
  @Size(max = 64, message = "VALIDATION_ERROR")
  private String label;
}
