package com.tickeasy.gateway.controller;

import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.gateway.filter.JwtAuthenticationFilter;
import com.tickeasy.gateway.model.dto.request.CreateWaitingRoomEntryRequest;
import com.tickeasy.gateway.model.dto.response.WaitingRoomEntryResponse;
import com.tickeasy.gateway.service.WaitingRoomService;
import jakarta.validation.Valid;
import java.net.URI;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

/** Buyer endpoints of the virtual waiting room, served by the gateway itself. */
@RestController
@RequestMapping("/api/v1/waiting-room-entries")
public class WaitingRoomEntryController {

  private static final String USER_ID_HEADER = JwtAuthenticationFilter.USER_ID_HEADER;

  private final WaitingRoomService waitingRoomService;

  public WaitingRoomEntryController(WaitingRoomService waitingRoomService) {
    this.waitingRoomService = waitingRoomService;
  }

  /**
   * Joins the waiting room of a session. Returns 201 for a new entry, 200 for the buyer's live
   * entry or when the session is already sold out.
   */
  @PostMapping
  public Mono<ResponseEntity<ApiResponse<WaitingRoomEntryResponse>>> create(
      @RequestHeader(USER_ID_HEADER) String accountId,
      @Valid @RequestBody CreateWaitingRoomEntryRequest request) {
    return waitingRoomService
        .createEntry(accountId, request.getSessionId())
        .map(
            result -> {
              WaitingRoomEntryResponse entry = result.entry();
              if (!result.created()) {
                return ResponseEntity.ok(ApiResponse.success(entry));
              }
              ApiResponse<WaitingRoomEntryResponse> body =
                  ApiResponse.<WaitingRoomEntryResponse>builder()
                      .success(true)
                      .status(HttpStatus.CREATED.value())
                      .code("SUCCESS")
                      .message("Waiting room entry created")
                      .data(entry)
                      .build();
              return ResponseEntity.created(
                      URI.create("/api/v1/waiting-room-entries/" + entry.getEntryId()))
                  .body(body);
            });
  }

  /** Gets the buyer's entry with its current position or queue pass. */
  @GetMapping("/{entryId}")
  public Mono<ApiResponse<WaitingRoomEntryResponse>> get(
      @RequestHeader(USER_ID_HEADER) String accountId, @PathVariable String entryId) {
    return waitingRoomService.getEntry(accountId, entryId).map(ApiResponse::success);
  }

  /** Streams position updates of the buyer's entry until it is admitted, sold out or expired. */
  @GetMapping(value = "/{entryId}/events", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
  public Flux<ServerSentEvent<WaitingRoomEntryResponse>> events(
      @RequestHeader(USER_ID_HEADER) String accountId, @PathVariable String entryId) {
    return waitingRoomService.streamEntryEvents(accountId, entryId);
  }
}
