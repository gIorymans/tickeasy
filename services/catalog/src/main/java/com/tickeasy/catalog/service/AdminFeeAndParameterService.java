package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.event.CreateFeeRateOverrideRequest;
import com.tickeasy.catalog.model.dto.event.DefaultFeeRateResponse;
import com.tickeasy.catalog.model.dto.event.FeeRateChangeQuery;
import com.tickeasy.catalog.model.dto.event.FeeRateChangeResponse;
import com.tickeasy.catalog.model.dto.event.FeeRateOverrideListQuery;
import com.tickeasy.catalog.model.dto.event.FeeRateOverrideResponse;
import com.tickeasy.catalog.model.dto.event.SystemParametersResponse;
import com.tickeasy.catalog.model.dto.event.UpdateDefaultFeeRateRequest;
import com.tickeasy.catalog.model.dto.event.UpdateFeeRateOverrideRequest;
import com.tickeasy.catalog.model.dto.event.UpdateSystemParametersRequest;
import com.tickeasy.common.dto.PageResponse;
import java.util.UUID;

public interface AdminFeeAndParameterService {

  DefaultFeeRateResponse getDefaultFeeRate();

  DefaultFeeRateResponse updateDefaultFeeRate(UUID adminId, UpdateDefaultFeeRateRequest request);

  PageResponse<FeeRateOverrideResponse> listOverrides(FeeRateOverrideListQuery query);

  FeeRateOverrideResponse createOverride(UUID adminId, CreateFeeRateOverrideRequest request);

  FeeRateOverrideResponse updateOverride(
      UUID adminId, String overrideId, UpdateFeeRateOverrideRequest request);

  void deleteOverride(UUID adminId, String overrideId);

  PageResponse<FeeRateChangeResponse> listFeeRateHistory(FeeRateChangeQuery query);

  SystemParametersResponse getSystemParameters();

  SystemParametersResponse updateSystemParameters(
      UUID adminId, UpdateSystemParametersRequest request);
}
