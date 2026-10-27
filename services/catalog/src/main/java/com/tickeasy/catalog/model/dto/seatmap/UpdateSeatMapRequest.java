package com.tickeasy.catalog.model.dto.seatmap;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.Data;

/** Full replacement payload for an existing, unlocked seat-map template. */
@Data
public class UpdateSeatMapRequest {
  @NotBlank(message = "VALIDATION_ERROR")
  @Size(max = 255, message = "VALIDATION_ERROR")
  private String name;

  @NotEmpty(message = "VALIDATION_ERROR")
  @Valid
  private List<ZoneRequest> zones;

  @Valid private List<SeatRequest> seats;
}
