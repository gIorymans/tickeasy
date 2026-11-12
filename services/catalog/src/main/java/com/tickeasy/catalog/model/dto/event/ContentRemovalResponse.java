package com.tickeasy.catalog.model.dto.event;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Response returned after an administrator removes violating content fields from an event. */
public record ContentRemovalResponse(
    String eventId,
    List<String> removedFields,
    String reason,
    UUID removedBy,
    Instant removedAt,
    Long revision) {}
