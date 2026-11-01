package com.tickeasy.common.dto;

import lombok.Data;
import lombok.EqualsAndHashCode;

/** Pagination query of a list endpoint that also lets the client choose the sort order. */
@Data
@EqualsAndHashCode(callSuper = true)
public class SortablePageRequest extends PageRequest {
  private String sortBy = "createdAt";
  private String sortDirection = "DESC";
}
