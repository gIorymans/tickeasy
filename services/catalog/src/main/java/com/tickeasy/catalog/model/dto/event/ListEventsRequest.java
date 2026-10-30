package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.validation.ValidEnum;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** Query of the organization event directory: pagination plus an optional exact status. */
@Data
@EqualsAndHashCode(callSuper = true)
public class ListEventsRequest extends PageRequest {
  @ValidEnum(enumClass = EventStatus.class, message = "CATALOG_EVENT_STATUS_INVALID")
  private String status;
}
