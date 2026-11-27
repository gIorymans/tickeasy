package com.tickeasy.ticketing.controller;

import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.validation.Patterns;
import com.tickeasy.ticketing.model.dto.AttendeePageResponse;
import com.tickeasy.ticketing.model.dto.ListAttendeesRequest;
import com.tickeasy.ticketing.service.AttendeeService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/organizations/current/events/{eventId}/attendees")
@RequiredArgsConstructor
@Validated
public class AttendeeController {

  private final AttendeeService attendeeService;

  @GetMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER, UserRole.CHECKIN_STAFF})
  public ResponseEntity<ApiResponse<AttendeePageResponse>> listAttendees(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String eventId,
      @Valid ListAttendeesRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    AttendeePageResponse response =
        attendeeService.listAttendees(
            actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId), request);
    return ResponseEntity.ok(ApiResponse.success(response));
  }
}
