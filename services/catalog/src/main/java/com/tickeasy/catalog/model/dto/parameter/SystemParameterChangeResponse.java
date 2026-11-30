package com.tickeasy.catalog.model.dto.parameter;

import java.time.Instant;

public record SystemParameterChangeResponse(
    String id,
    String group,
    String key,
    Integer previousValue,
    Integer newValue,
    Instant occurredAt,
    SystemParameterActorResponse actor) {}
