package com.tickeasy.catalog.search;

import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * Internal Spring application event requesting immediate Elasticsearch projection synchronization
 * for one or more events after their MongoDB state changes.
 */
public record EventSearchSyncRequestedEvent(Set<UUID> eventIds) {

  public EventSearchSyncRequestedEvent {
    eventIds =
        eventIds == null
            ? Set.of()
            : eventIds.stream()
                .filter(Objects::nonNull)
                .collect(java.util.stream.Collectors.toUnmodifiableSet());
  }

  public EventSearchSyncRequestedEvent(UUID eventId) {
    this(eventId == null ? Set.of() : Set.of(eventId));
  }
}
