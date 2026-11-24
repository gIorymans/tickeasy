package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.List;
import lombok.Data;

/**
 * Content of a new draft event. Status, ownership, prices and slug are server controlled, so the
 * request accepts no field for them.
 */
@Data
public class CreateEventRequest {
  @NotNull(message = "CATALOG_EVENT_NAME_REQUIRED")
  @Valid
  private LocalizedTextRequest name;

  /** Language the organizer writes in; the other language is an optional translation. */
  @Pattern(regexp = "vi|en", message = "CATALOG_EVENT_CONTENT_LOCALE_INVALID")
  private String contentLocale;

  @NotBlank(message = "CATALOG_EVENT_CATEGORY_REQUIRED")
  @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_CATEGORY_INVALID")
  private String categoryId;

  @NotNull(message = "CATALOG_EVENT_VENUE_REQUIRED")
  @Valid
  private EventVenueRequest venue;

  @Valid private LocalizedTextRequest description;

  @Valid private LocalizedTextRequest rules;

  @Valid private List<@NotNull(message = "CATALOG_FAQ_REQUIRED") @Valid EventFaqRequest> faqs;
}
