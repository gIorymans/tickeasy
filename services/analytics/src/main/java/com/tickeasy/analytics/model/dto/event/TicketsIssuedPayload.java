package com.tickeasy.analytics.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.util.List;

@JsonIgnoreProperties(ignoreUnknown = true)
public record TicketsIssuedPayload(
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String orderId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String catalogEventId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String sessionId,
    @NotNull(message = "VALIDATION_ERROR") Instant issuedAt,
    @NotEmpty(message = "VALIDATION_ERROR") @Valid List<IssuedTicketItem> tickets) {

  @JsonIgnoreProperties(ignoreUnknown = true)
  public record IssuedTicketItem(
      @NotBlank(message = "VALIDATION_ERROR")
          @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
          String ticketId,
      @NotBlank(message = "VALIDATION_ERROR")
          @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
          String orderItemId,
      @NotBlank(message = "VALIDATION_ERROR") String ticketTypeName,
      @NotBlank(message = "VALIDATION_ERROR") String status) {}
}
