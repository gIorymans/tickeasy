package com.tickeasy.notification.model.dto.event;

import java.util.UUID;

/**
 * Payload of the internal {@code TICKET_EMAIL_REQUESTED} command: send the tickets of an order
 * again to the contact of the order. Topic {@code notification-events}, key the notification id.
 *
 * @param notificationId delivery record in {@code notifications}, created PENDING by the API
 */
public record TicketEmailRequestedPayload(UUID notificationId, UUID orderId, UUID requestedBy) {}
