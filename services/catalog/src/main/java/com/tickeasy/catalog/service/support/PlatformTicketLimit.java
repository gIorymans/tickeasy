package com.tickeasy.catalog.service.support;

import com.tickeasy.catalog.model.entity.PlatformConfig;
import com.tickeasy.catalog.model.enums.PlatformSystemParameterGroup;
import com.tickeasy.catalog.repository.PlatformConfigRepository;

/** Per-account ticket limit the platform administrator configures. */
public final class PlatformTicketLimit {

  private PlatformTicketLimit() {}

  /** The configured limit, or its default while the administrator has not saved one. */
  public static int current(PlatformConfigRepository repository) {
    PlatformSystemParameterGroup.Definition definition =
        PlatformSystemParameterGroup.accountTicketLimit();
    PlatformConfig config =
        repository.findByKey(PlatformSystemParameterGroup.OPERATIONS.getConfigKey()).orElse(null);
    Integer stored = definition.readFrom(config);
    return stored != null ? stored : definition.defaultValue();
  }
}
