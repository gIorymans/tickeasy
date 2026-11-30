package com.tickeasy.analytics.model.dto.parameter;

import java.time.Instant;
import java.util.Map;

public record SystemParameterGroupResponse(
    String group,
    Map<String, Integer> values,
    Instant updatedAt,
    SystemParameterActorResponse updatedBy) {}
