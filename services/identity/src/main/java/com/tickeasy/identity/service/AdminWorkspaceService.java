package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.request.AdminSearchRequest;
import com.tickeasy.identity.model.dto.response.AdminQueueCountsResponse;
import com.tickeasy.identity.model.dto.response.AdminSearchResponse;
import java.util.UUID;

/** Sidebar queue counts and quick search of the platform admin workspace. */
public interface AdminWorkspaceService {

  AdminQueueCountsResponse getQueueCounts(UUID staffAccountId);

  AdminSearchResponse search(UUID staffAccountId, AdminSearchRequest request);
}
