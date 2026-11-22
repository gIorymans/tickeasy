package com.tickeasy.notification.model.dto;

import java.time.Instant;
import java.util.UUID;

/**
 * Receipt of a queued ticket email.
 *
 * @param notificationId delivery record that tracks the email
 * @param email address the tickets are sent to, the contact of the order
 * @param sentAt when the request was accepted
 * @param nextAllowedAt earliest time the buyer may request another email
 */
public record TicketEmailReceiptResponse(
    UUID notificationId, String email, Instant sentAt, Instant nextAllowedAt) {}
