package com.tickeasy.ticketing.controller;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.validation.Patterns;
import com.tickeasy.ticketing.model.dto.CheckinEventResponse;
import com.tickeasy.ticketing.model.dto.CheckinEventSessionsResponse;
import com.tickeasy.ticketing.service.CheckinService;
import jakarta.validation.constraints.Pattern;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Events and sessions available to the signed-in account for gate check-in. */
@RestController
@RequestMapping("/api/v1/accounts/me/checkin-events")
@RequiredArgsConstructor
public class CheckinEventController {

  private final CheckinService checkinService;

  /** Lists all events the caller is currently authorized to check in. */
  @GetMapping
  public ResponseEntity<ApiResponse<List<CheckinEventResponse>>> listEvents() {
    UserContext actor = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(checkinService.listCheckinEvents(actor.getUserId())));
  }

  /** Lists sessions and check-in windows of an authorized event. */
  @GetMapping("/{eventId}/sessions")
  public ResponseEntity<ApiResponse<CheckinEventSessionsResponse>> listSessions(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String eventId) {
    UserContext actor = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(
            checkinService.listCheckinEventSessions(actor, UUID.fromString(eventId))));
  }
}
