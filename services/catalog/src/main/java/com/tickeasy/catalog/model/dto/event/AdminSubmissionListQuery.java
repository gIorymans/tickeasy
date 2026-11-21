package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.catalog.model.entity.Event.ApprovalStatus;
import com.tickeasy.common.dto.PageRequest;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;

/** Query parameters for filtering event submission reviews by administrator. */
@Data
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode(callSuper = true)
public class AdminSubmissionListQuery extends PageRequest {
  private ApprovalStatus status;
  private Boolean assignedToMe;
}
