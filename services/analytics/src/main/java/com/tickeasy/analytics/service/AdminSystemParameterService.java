package com.tickeasy.analytics.service;

import com.tickeasy.analytics.model.dto.parameter.SystemParameterChangeResponse;
import com.tickeasy.analytics.model.dto.parameter.SystemParameterGroupResponse;
import com.tickeasy.analytics.model.dto.parameter.UpdateSystemParameterValuesRequest;
import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import java.util.UUID;

public interface AdminSystemParameterService {

  SystemParameterGroupResponse getGroup(UUID actorAccountId, String groupCode);

  SystemParameterGroupResponse updateGroup(
      UUID actorAccountId, String groupCode, UpdateSystemParameterValuesRequest request);

  PageResponse<SystemParameterChangeResponse> listHistory(
      UUID actorAccountId, String groupCode, PageRequest pageRequest);
}
