package com.tickeasy.catalog.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.List;
import lombok.Data;

/**
 * Partial update of event content. A field that is absent or {@code null} keeps its stored value; a
 * field that is present replaces the stored one entirely (an empty {@code faqs} list clears the
 * FAQs). Status, ownership, prices, banner and slug are not editable here.
 */
@Data
public class PatchEventRequest {
  @Valid private LocalizedTextRequest name;

  /** Language the organizer writes in; the other language is an optional translation. */
  @Pattern(regexp = "vi|en", message = "CATALOG_EVENT_CONTENT_LOCALE_INVALID")
  private String contentLocale;

  @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_CATEGORY_INVALID")
  private String categoryId;

  @Valid private EventVenueRequest venue;

  @Valid private LocalizedTextRequest description;

  @Valid private LocalizedTextRequest rules;

  @Valid private List<@NotNull(message = "CATALOG_FAQ_REQUIRED") @Valid EventFaqRequest> faqs;

  /** An empty patch is a client mistake, not a no-op. */
  @JsonIgnore
  @AssertTrue(message = "CATALOG_EVENT_PATCH_EMPTY")
  public boolean isAnyFieldPresent() {
    return name != null
        || contentLocale != null
        || categoryId != null
        || venue != null
        || description != null
        || rules != null
        || faqs != null;
  }
}
