package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.catalog.model.entity.FeeRateOverride;
import java.time.Instant;
import java.util.UUID;

/** API response representing an organization or event fee rate override. */
public record FeeRateOverrideResponse(
    String id,
    FeeRateOverride.Scope scope,
    UUID targetId,
    Integer feeRateBp,
    String reason,
    Instant effectiveFrom,
    Instant effectiveTo,
    UUID createdBy,
    UUID updatedBy,
    Instant createdAt,
    Instant updatedAt) {

  /** Maps a {@link FeeRateOverride} entity to its API response representation. */
  public static FeeRateOverrideResponse fromEntity(FeeRateOverride entity) {
    if (entity == null) {
      return null;
    }
    return new FeeRateOverrideResponse(
        entity.getId() != null ? entity.getId().toHexString() : null,
        entity.getScope(),
        entity.getTargetId(),
        entity.getFeeRateBp(),
        entity.getReason(),
        entity.getEffectiveFrom(),
        entity.getEffectiveTo(),
        entity.getCreatedBy(),
        entity.getUpdatedBy(),
        entity.getCreatedAt(),
        entity.getUpdatedAt());
  }
}
