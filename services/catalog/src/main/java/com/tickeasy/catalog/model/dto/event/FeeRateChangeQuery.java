package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.catalog.model.entity.PlatformConfigChange;
import com.tickeasy.common.dto.PageRequest;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode(callSuper = true)
public class FeeRateChangeQuery extends PageRequest {

  private PlatformConfigChange.Scope scope;
  private UUID targetId;
}
