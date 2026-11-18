package com.tickeasy.ticketing.controller;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.validation.Patterns;
import com.tickeasy.ticketing.model.dto.QrCredentialResponse;
import com.tickeasy.ticketing.model.dto.TicketDetailResponse;
import com.tickeasy.ticketing.service.TicketService;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** One ticket of the signed-in buyer and its dynamic QR credential. */
@RestController
@RequestMapping("/api/v1/tickets")
@RequiredArgsConstructor
public class TicketController {

  private final TicketService ticketService;

  /**
   * Reads one ticket owned by the caller.
   *
   * @return HTTP 200 with the ticket, 404 {@code TICKET_NOT_FOUND} or 403 {@code
   *     TICKET_ACCESS_DENIED}
   */
  @GetMapping("/{ticketId}")
  public ResponseEntity<ApiResponse<TicketDetailResponse>> get(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "TICKET_ID_INVALID")
          String ticketId) {
    UserContext actor = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(
            ticketService.getMyTicket(actor.getUserId(), UUID.fromString(ticketId))));
  }

  /**
   * Returns the QR state of a ticket owned by the caller and, while it is {@code ACTIVE}, the QR
   * key. The response is never cached because the key is sensitive.
   *
   * @return HTTP 200 with the QR credential, 404 {@code TICKET_NOT_FOUND} or 403 {@code
   *     TICKET_ACCESS_DENIED}
   */
  @GetMapping("/{ticketId}/qr-credential")
  public ResponseEntity<ApiResponse<QrCredentialResponse>> getQrCredential(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "TICKET_ID_INVALID")
          String ticketId) {
    UserContext actor = UserContextHolder.require();
    QrCredentialResponse credential =
        ticketService.getQrCredential(actor.getUserId(), UUID.fromString(ticketId));
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(ApiResponse.success(credential));
  }
}
