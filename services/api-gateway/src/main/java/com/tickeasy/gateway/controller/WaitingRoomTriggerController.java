package com.tickeasy.gateway.controller;

import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.gateway.model.dto.request.WaitingRoomAlertRequest;
import com.tickeasy.gateway.model.dto.response.WaitingRoomAlertResponse;
import com.tickeasy.gateway.service.WaitingRoomService;
import org.springframework.http.HttpHeaders;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

/**
 * SigNoz alert webhook that switches waiting rooms on and off. Public at the JWT layer; callers
 * authenticate with the shared webhook secret instead.
 */
@RestController
@RequestMapping("/api/v1/internal/waiting-room")
public class WaitingRoomTriggerController {

  private final WaitingRoomService waitingRoomService;

  public WaitingRoomTriggerController(WaitingRoomService waitingRoomService) {
    this.waitingRoomService = waitingRoomService;
  }

  /** Records firing and resolved alerts from a SigNoz notification. */
  @PostMapping("/trigger")
  public Mono<ApiResponse<WaitingRoomAlertResponse>> trigger(
      @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
      @RequestBody WaitingRoomAlertRequest request) {
    return waitingRoomService.handleAlert(authorization, request).map(ApiResponse::success);
  }
}
