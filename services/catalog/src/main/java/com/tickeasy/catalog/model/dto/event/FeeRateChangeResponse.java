package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.catalog.model.dto.parameter.SystemParameterActorResponse;
import com.tickeasy.catalog.model.entity.PlatformConfigChange;
import java.time.Instant;
import java.util.UUID;

public record FeeRateChangeResponse(
    String id,
    PlatformConfigChange.Scope scope,
    UUID targetId,
    String key,
    Integer previousValue,
    Integer newValue,
    String note,
    Instant occurredAt,
    SystemParameterActorResponse actor) {

  public static FeeRateChangeResponse fromEntity(PlatformConfigChange change) {
    if (change == null) {
      return null;
    }
    SystemParameterActorResponse actor =
        change.getActorAccountId() != null
            ? new SystemParameterActorResponse(change.getActorAccountId(), change.getActorName())
            : null;
    return new FeeRateChangeResponse(
        change.getId() != null ? change.getId().toHexString() : null,
        change.getScope(),
        change.getTargetId(),
        change.getKey(),
        change.getPreviousValue(),
        change.getNewValue(),
        change.getNote(),
        change.getOccurredAt(),
        actor);
  }
}
