package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.event.AdminEventListQuery;
import com.tickeasy.catalog.model.dto.event.AdminEventSummaryResponse;
import com.tickeasy.common.dto.PageResponse;

/** Read-only queries platform admins run over published events. */
public interface AdminEventQueryService {

  /**
   * Lists approved events in one sale state: upcoming ones with the sale opening soonest first,
   * published ones with the sale closing soonest first.
   *
   * @param query sale state, keyword, organization and page
   * @return one page of events with their sessions summarized
   */
  PageResponse<AdminEventSummaryResponse> listPublished(AdminEventListQuery query);
}
