package com.tickeasy.ticketing.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

/**
 * Fields of {@code ORDER_PAID} v1 that Ticketing needs to issue tickets, see
 * libs/tickeasy-contracts/event-contracts/schemas/order/order-paid.v1.schema.json. Amounts and fees
 * are ignored. {@code contact} is PII and must not be logged.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record OrderPaidPayload(
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String orderId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String catalogEventId,
    String eventName,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String sessionId,
    @NotNull(message = "VALIDATION_ERROR") Instant sessionStartAt,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String buyerAccountId,
    @NotNull(message = "VALIDATION_ERROR") @Valid Contact contact,
    @NotEmpty(message = "VALIDATION_ERROR")
        List<@NotNull(message = "VALIDATION_ERROR") @Valid Item> items) {

  /** Ticket recipient entered at checkout; sizes follow the tickets.customer_* columns. */
  @JsonIgnoreProperties(ignoreUnknown = true)
  public record Contact(
      @Size(max = 255, message = "VALIDATION_ERROR") String name,
      @NotBlank(message = "VALIDATION_ERROR") @Size(max = 255, message = "VALIDATION_ERROR")
          String email,
      @NotBlank(message = "VALIDATION_ERROR") @Size(max = 50, message = "VALIDATION_ERROR")
          String phone) {

    /** Keeps the recipient out of logs. */
    @Override
    public String toString() {
      return "Contact[redacted]";
    }
  }

  /** One order item; quantity is always 1, so each item becomes exactly one ticket. */
  @JsonIgnoreProperties(ignoreUnknown = true)
  public record Item(
      @NotBlank(message = "VALIDATION_ERROR")
          @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
          String orderItemId,
      @NotBlank(message = "VALIDATION_ERROR") String ticketTypeName,
      @Size(max = 50, message = "VALIDATION_ERROR") String seatLabel) {}
}
