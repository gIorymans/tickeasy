package com.tickeasy.ticketing.model.dto;

import com.tickeasy.common.validation.Patterns;
import com.tickeasy.common.validation.ValidEnum;
import com.tickeasy.ticketing.model.entity.Ticket;
import jakarta.validation.constraints.Pattern;
import java.util.Locale;

public record CreateAttendeeExportRequest(
    @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String sessionId,
    String ticketClass,
    @ValidEnum(enumClass = Ticket.Status.class, message = "VALIDATION_ERROR") String status,
    String q) {

  public CreateAttendeeExportRequest {
    sessionId = normalizeOptionalText(sessionId);
    ticketClass = normalizeOptionalText(ticketClass);
    status = normalizeOptionalStatus(status);
    q = normalizeOptionalText(q);
  }

  private static String normalizeOptionalText(String raw) {
    if (raw == null || raw.isBlank()) {
      return null;
    }
    return raw.trim();
  }

  private static String normalizeOptionalStatus(String raw) {
    if (raw == null || raw.isBlank()) {
      return null;
    }
    return raw.trim().toUpperCase(Locale.ROOT);
  }
}
