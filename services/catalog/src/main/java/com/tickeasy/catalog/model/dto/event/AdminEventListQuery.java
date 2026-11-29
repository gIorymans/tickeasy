package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;

/**
 * Filters of the platform admin list of approved events. {@code saleState} picks one group: {@code
 * UPCOMING} for approved events whose sale has not opened ({@code APPROVED}), and published events
 * split the way the organizer workspace does: {@code ON_SALE} when sales run, {@code SALE_PAUSED}
 * when the organizer, a refund request or a suspension paused them.
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode(callSuper = true)
public class AdminEventListQuery extends PageRequest {

  /** {@code ON_SALE} (default), {@code SALE_PAUSED} or {@code UPCOMING}. */
  @Pattern(
      regexp = "^(ON_SALE|SALE_PAUSED|UPCOMING)$",
      message = "CATALOG_EVENT_SEARCH_FILTER_INVALID")
  private String saleState;

  /** Part of the Vietnamese or English name, or of the slug. */
  @Size(max = 100, message = "CATALOG_EVENT_SEARCH_KEYWORD_INVALID")
  private String q;

  /** Only the events of this organization. */
  @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_SEARCH_FILTER_INVALID")
  private String orgId;
}
