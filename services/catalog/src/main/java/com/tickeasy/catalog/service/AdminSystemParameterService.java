package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.parameter.SystemParameterChangeResponse;
import com.tickeasy.catalog.model.dto.parameter.SystemParameterGroupResponse;
import com.tickeasy.catalog.model.dto.parameter.UpdateSystemParameterValuesRequest;
import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import java.util.UUID;

public interface AdminSystemParameterService {

  SystemParameterGroupResponse getGroup(String groupCode);

  SystemParameterGroupResponse updateGroup(
      UUID adminId, String groupCode, UpdateSystemParameterValuesRequest request);

  PageResponse<SystemParameterChangeResponse> listHistory(
      String groupCode, PageRequest pageRequest);
}
