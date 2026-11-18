package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.event.CreateFeeRateOverrideRequest;
import com.tickeasy.catalog.model.dto.event.DefaultFeeRateResponse;
import com.tickeasy.catalog.model.dto.event.FeeRateOverrideListQuery;
import com.tickeasy.catalog.model.dto.event.FeeRateOverrideResponse;
import com.tickeasy.catalog.model.dto.event.SystemParametersResponse;
import com.tickeasy.catalog.model.dto.event.UpdateDefaultFeeRateRequest;
import com.tickeasy.catalog.model.dto.event.UpdateFeeRateOverrideRequest;
import com.tickeasy.catalog.model.dto.event.UpdateSystemParametersRequest;
import com.tickeasy.common.dto.PageResponse;
import java.util.UUID;

/** Service contract for platform commission fee configuration, overrides, and system parameters. */
public interface AdminFeeAndParameterService {

  /** Retrieves the platform default commission and gateway fee configuration. */
  DefaultFeeRateResponse getDefaultFeeRate();

  /** Updates the platform default commission and gateway fee configuration. */
  DefaultFeeRateResponse updateDefaultFeeRate(UUID adminId, UpdateDefaultFeeRateRequest request);

  /** Lists active fee rate overrides matching optional scope and target filters. */
  PageResponse<FeeRateOverrideResponse> listOverrides(FeeRateOverrideListQuery query);

  /** Creates a new fee rate override for an organization or an unlocked event. */
  FeeRateOverrideResponse createOverride(UUID adminId, CreateFeeRateOverrideRequest request);

  /** Updates an existing active fee rate override, rejecting locked events. */
  FeeRateOverrideResponse updateOverride(
      UUID adminId, String overrideId, UpdateFeeRateOverrideRequest request);

  /** Soft-deletes an active fee rate override, rejecting locked events. */
  void deleteOverride(UUID adminId, String overrideId);

  /** Retrieves the operational system parameters or their platform defaults. */
  SystemParametersResponse getSystemParameters();

  /** Updates and persists the operational system parameters. */
  SystemParametersResponse updateSystemParameters(
      UUID adminId, UpdateSystemParametersRequest request);
}
