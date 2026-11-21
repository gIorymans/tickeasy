package com.tickeasy.ticketing.controller;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.ticketing.model.dto.ListMyTicketsRequest;
import com.tickeasy.ticketing.model.dto.TicketPageResponse;
import com.tickeasy.ticketing.service.TicketService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** "Vé của tôi": tickets owned by the signed-in account, whatever its role. */
@RestController
@RequestMapping("/api/v1/accounts/me/tickets")
@RequiredArgsConstructor
public class MyTicketController {

  private final TicketService ticketService;

  /**
   * Lists the tickets of the caller in one tab ({@code ?timeframe=UPCOMING|PAST&page=0&size=20}).
   *
   * @return HTTP 200 with one page of tickets in the standard API envelope
   */
  @GetMapping
  public ResponseEntity<ApiResponse<TicketPageResponse>> list(@Valid ListMyTicketsRequest request) {
    UserContext actor = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(ticketService.listMyTickets(actor.getUserId(), request)));
  }
}
