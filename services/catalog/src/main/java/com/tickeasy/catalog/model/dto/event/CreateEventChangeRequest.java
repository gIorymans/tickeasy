package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Request payload for organizers to create an event change request for approved/published events.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CreateEventChangeRequest {

  @Valid private LocalizedTextRequest name;

  @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_CATEGORY_ID_INVALID")
  private String categoryId;

  @Valid private EventVenueRequest venue;

  private Instant saleStartAt;

  private Instant saleEndAt;

  @Valid private List<SessionChangeItem> sessions;

  @NotBlank(message = "CATALOG_CHANGE_REQUEST_REASON_REQUIRED")
  @Size(max = 1000, message = "CATALOG_CHANGE_REQUEST_REASON_REQUIRED")
  private String reason;

  @Getter
  @Setter
  @Builder
  @NoArgsConstructor
  @AllArgsConstructor
  public static class SessionChangeItem {

    @NotBlank
    @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_SESSION_ID_INVALID")
    private String sessionId;

    @NotNull private Instant startsAt;

    @NotNull private Instant endsAt;

    private Instant checkinOpensAt;

    private Instant checkinClosesAt;
  }
}
