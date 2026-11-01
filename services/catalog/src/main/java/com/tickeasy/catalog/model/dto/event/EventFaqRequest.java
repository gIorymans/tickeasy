package com.tickeasy.catalog.model.dto.event;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

/** One frequently asked question of an event. */
@Data
public class EventFaqRequest {
  @NotNull(message = "CATALOG_FAQ_QUESTION_REQUIRED")
  @Valid
  private LocalizedTextRequest question;

  @NotNull(message = "CATALOG_FAQ_ANSWER_REQUIRED")
  @Valid
  private LocalizedTextRequest answer;
}
