package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.catalog.model.entity.FeeRateOverride;
import com.tickeasy.common.dto.PageRequest;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;

/** Query parameters for filtering and paginating active fee rate overrides. */
@Data
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode(callSuper = true)
public class FeeRateOverrideListQuery extends PageRequest {

  private FeeRateOverride.Scope scope;
  private UUID targetId;
}
