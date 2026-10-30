package com.tickeasy.catalog.model.dto.event;

import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import lombok.Data;

/** Schedule of a new session; all four UTC instants are required. */
@Data
public class CreateEventSessionRequest {
  @NotNull(message = "CATALOG_SESSION_STARTS_AT_REQUIRED")
  private Instant startsAt;

  @NotNull(message = "CATALOG_SESSION_ENDS_AT_REQUIRED")
  private Instant endsAt;

  @NotNull(message = "CATALOG_SESSION_CHECKIN_OPENS_AT_REQUIRED")
  private Instant checkinOpensAt;

  @NotNull(message = "CATALOG_SESSION_CHECKIN_CLOSES_AT_REQUIRED")
  private Instant checkinClosesAt;
}
