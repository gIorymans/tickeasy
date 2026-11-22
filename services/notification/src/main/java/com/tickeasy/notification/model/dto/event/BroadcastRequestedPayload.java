package com.tickeasy.notification.model.dto.event;

import java.util.UUID;

/**
 * Payload of the internal {@code BROADCAST_REQUESTED} command: expand the campaign into deliveries
 * and send them in batches. Topic {@code notification-events}, key the campaign id.
 */
public record BroadcastRequestedPayload(UUID campaignId) {}
