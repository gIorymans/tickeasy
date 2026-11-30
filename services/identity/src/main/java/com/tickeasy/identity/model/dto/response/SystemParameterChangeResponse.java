package com.tickeasy.identity.model.dto.response;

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
