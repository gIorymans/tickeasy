package com.tickeasy.ticketing.model.dto;

import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.validation.Patterns;
import com.tickeasy.common.validation.ValidEnum;
import com.tickeasy.ticketing.model.entity.Ticket;
import jakarta.validation.constraints.Pattern;
import java.util.Locale;
import lombok.Data;
import lombok.EqualsAndHashCode;

@Data
@EqualsAndHashCode(callSuper = true)
public class ListAttendeesRequest extends PageRequest {
  @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
  private String sessionId;

  private String ticketClass;

  @ValidEnum(enumClass = Ticket.Status.class, message = "VALIDATION_ERROR")
  private String status;

  private String q;
  private String sortBy = "issuedAt";
  private String sortDirection = "DESC";

  public void setSessionId(String sessionId) {
    this.sessionId = normalizeOptionalText(sessionId);
  }

  public void setTicketClass(String ticketClass) {
    this.ticketClass = normalizeOptionalText(ticketClass);
  }

  public void setStatus(String status) {
    this.status =
        status == null || status.isBlank() ? null : status.trim().toUpperCase(Locale.ROOT);
  }

  public void setQ(String q) {
    this.q = normalizeOptionalText(q);
  }

  private static String normalizeOptionalText(String raw) {
    if (raw == null || raw.isBlank()) {
      return null;
    }
    return raw.trim();
  }
}
