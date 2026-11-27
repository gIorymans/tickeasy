package com.tickeasy.ticketing.model.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.tickeasy.ticketing.model.entity.Ticket;
import java.util.UUID;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record AttendeeExportFilters(
    UUID sessionId, String ticketClass, Ticket.Status status, String query) {}
