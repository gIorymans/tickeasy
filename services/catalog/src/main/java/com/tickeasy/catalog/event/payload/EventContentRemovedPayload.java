package com.tickeasy.catalog.event.payload;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * An administrator removed violating content of an event. {@code recipientAccountIds} are the
 * creator and the submitter of the event, so Notification can tell the organizer without calling
 * back into Catalog or Identity.
 */
public record EventContentRemovedPayload(
    UUID eventId,
    UUID orgId,
    String eventName,
    List<UUID> recipientAccountIds,
    List<String> removedFields,
    String reason,
    UUID removedBy,
    Instant removedAt) {}
