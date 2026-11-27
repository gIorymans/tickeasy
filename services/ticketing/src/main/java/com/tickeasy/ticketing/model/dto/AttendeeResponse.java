package com.tickeasy.ticketing.model.dto;

import com.tickeasy.ticketing.model.entity.Ticket;
import java.time.Instant;

public record AttendeeResponse(
    String id,
    String orderId,
    String sessionId,
    String customerName,
    String customerPhoneMasked,
    String customerEmailMasked,
    String ticketClassName,
    String seatLabel,
    Ticket.Status status,
    Instant checkedInAt,
    Instant issuedAt) {}
