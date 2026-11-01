package com.tickeasy.catalog.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.AssertTrue;
import java.time.Instant;
import lombok.Data;

/** Partial schedule change; an absent or {@code null} instant keeps the stored value. */
@Data
public class PatchEventSessionRequest {
  private Instant startsAt;
  private Instant endsAt;
  private Instant checkinOpensAt;
  private Instant checkinClosesAt;

  /** An empty patch is a client mistake, not a no-op. */
  @JsonIgnore
  @AssertTrue(message = "CATALOG_SESSION_PATCH_EMPTY")
  public boolean isAnyFieldPresent() {
    return startsAt != null || endsAt != null || checkinOpensAt != null || checkinClosesAt != null;
  }
}
