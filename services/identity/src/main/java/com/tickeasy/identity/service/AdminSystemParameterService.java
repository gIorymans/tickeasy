package com.tickeasy.identity.service;

import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.identity.model.dto.request.UpdateSystemParameterValuesRequest;
import com.tickeasy.identity.model.dto.response.SystemParameterChangeResponse;
import com.tickeasy.identity.model.dto.response.SystemParameterGroupResponse;
import java.util.UUID;

public interface AdminSystemParameterService {

  SystemParameterGroupResponse getGroup(UUID staffAccountId, String groupCode);

  SystemParameterGroupResponse updateGroup(
      UUID staffAccountId, String groupCode, UpdateSystemParameterValuesRequest request);

  PageResponse<SystemParameterChangeResponse> listHistory(
      UUID staffAccountId, String groupCode, PageRequest pageRequest);
}
