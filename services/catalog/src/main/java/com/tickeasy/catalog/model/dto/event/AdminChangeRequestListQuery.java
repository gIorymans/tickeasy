package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.catalog.model.entity.EventChangeRequest;
import com.tickeasy.common.dto.PageRequest;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;

/** Query parameters for administrators filtering and paginating event change requests. */
@Data
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode(callSuper = true)
public class AdminChangeRequestListQuery extends PageRequest {

  private EventChangeRequest.Status status;
  private UUID eventId;
  private Boolean assignedToMe;
}
