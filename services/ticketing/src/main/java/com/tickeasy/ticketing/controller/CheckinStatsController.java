package com.tickeasy.ticketing.controller;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.validation.Patterns;
import com.tickeasy.ticketing.model.dto.SessionCheckinStatsResponse;
import com.tickeasy.ticketing.service.CheckinService;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Realtime check-in statistics endpoint for event sessions. */
@RestController
@RequestMapping("/api/v1/event-sessions")
@RequiredArgsConstructor
public class CheckinStatsController {

  private final CheckinService checkinService;

  /** Returns total, checked-in, remaining tickets and check-in rate for the session. */
  @GetMapping("/{sessionId}/checkin-stats")
  public ResponseEntity<ApiResponse<SessionCheckinStatsResponse>> getSessionStats(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
          String sessionId) {
    UserContext actor = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(
            checkinService.getSessionCheckinStats(actor, UUID.fromString(sessionId))));
  }
}
