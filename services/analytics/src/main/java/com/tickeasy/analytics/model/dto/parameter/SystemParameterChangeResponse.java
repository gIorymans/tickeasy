package com.tickeasy.analytics.model.dto.parameter;

import java.time.Instant;
import java.util.UUID;

public record SystemParameterChangeResponse(
    UUID id,
    String group,
    String key,
    Integer previousValue,
    Integer newValue,
    Instant occurredAt,
    SystemParameterActorResponse actor) {}
