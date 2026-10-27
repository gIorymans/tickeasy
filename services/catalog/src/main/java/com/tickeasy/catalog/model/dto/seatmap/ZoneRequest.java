package com.tickeasy.catalog.model.dto.seatmap;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** Request representation of one seat-map zone. */
@Data
public class ZoneRequest {
  @NotBlank(message = "VALIDATION_ERROR")
  @Size(max = 64, message = "VALIDATION_ERROR")
  private String id;

  @NotBlank(message = "VALIDATION_ERROR")
  @Size(max = 255, message = "VALIDATION_ERROR")
  private String name;

  @NotBlank(message = "VALIDATION_ERROR")
  @Size(max = 7, message = "VALIDATION_ERROR")
  private String color;

  @NotBlank(message = "VALIDATION_ERROR")
  private String type;

  private Integer capacity;
}
