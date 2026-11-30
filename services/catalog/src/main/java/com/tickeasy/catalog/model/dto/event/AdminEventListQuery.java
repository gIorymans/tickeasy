package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.validation.Patterns;
import com.tickeasy.common.validation.ValidEnum;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode(callSuper = true)
public class AdminEventListQuery extends PageRequest {

  @Size(max = 100, message = "CATALOG_EVENT_SEARCH_KEYWORD_INVALID")
  private String q;

  @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_SEARCH_FILTER_INVALID")
  private String orgId;

  @ValidEnum(enumClass = EventStatus.class, message = "CATALOG_EVENT_STATUS_INVALID")
  private String status;
}
