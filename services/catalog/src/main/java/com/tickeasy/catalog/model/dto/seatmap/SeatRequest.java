package com.tickeasy.catalog.model.dto.seatmap;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** Request representation of one numbered seat. */
@Data
public class SeatRequest {
  @NotBlank(message = "CATALOG_SEAT_ZONE_REQUIRED")
  @Size(max = 64, message = "CATALOG_SEAT_ZONE_INVALID")
  private String zoneId;

  @NotBlank(message = "CATALOG_SEAT_ROW_REQUIRED")
  @Size(max = 32, message = "CATALOG_SEAT_ROW_TOO_LONG")
  private String row;

  @NotNull(message = "CATALOG_SEAT_COLUMN_REQUIRED")
  @Positive(message = "CATALOG_SEAT_COLUMN_INVALID")
  private Integer col;

  @NotBlank(message = "CATALOG_SEAT_LABEL_REQUIRED")
  @Size(max = 64, message = "CATALOG_SEAT_LABEL_TOO_LONG")
  private String label;

  /** Optional editor canvas position. */
  @PositiveOrZero(message = "CATALOG_SEAT_POSITION_INVALID")
  private Integer x;

  @PositiveOrZero(message = "CATALOG_SEAT_POSITION_INVALID")
  private Integer y;
}
