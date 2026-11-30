package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.event.AdminEventDetailResponse;
import com.tickeasy.catalog.model.dto.event.AdminEventListQuery;
import com.tickeasy.catalog.model.dto.event.AdminEventSummaryResponse;
import com.tickeasy.common.dto.PageResponse;
import java.util.UUID;

public interface AdminEventService {

  PageResponse<AdminEventSummaryResponse> list(AdminEventListQuery query);

  AdminEventDetailResponse getDetail(UUID eventId);
}
