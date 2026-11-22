package com.tickeasy.identity.controller;

import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.identity.model.dto.request.AssignEventStaffRequest;
import com.tickeasy.identity.model.dto.response.EventStaffResponse;
import com.tickeasy.identity.model.dto.response.RemoveEventStaffResponse;
import com.tickeasy.identity.service.OrganizationEventStaffService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Staff assigned to one event of the current organization. */
@RestController
@RequestMapping("/api/v1/organizations/current/events/{eventId}/staff")
@RequiredArgsConstructor
public class OrganizationEventStaffController {

  private final OrganizationEventStaffService eventStaffService;

  /** Lists members assigned to the event; ORG_MANAGER for any event, EVENT_MANAGER if assigned. */
  @GetMapping
  public ResponseEntity<ApiResponse<List<EventStaffResponse>>> listEventStaff(
      @PathVariable UUID eventId) {
    return ResponseEntity.ok(
        ApiResponse.success(eventStaffService.listEventStaff(currentAccountId(), eventId)));
  }

  /** Assigns a member; an EVENT_MANAGER may only assign CHECKIN_STAFF to their own events. */
  @PostMapping
  public ResponseEntity<ApiResponse<EventStaffResponse>> assignStaff(
      @PathVariable UUID eventId, @Valid @RequestBody AssignEventStaffRequest request) {
    EventStaffResponse staff = eventStaffService.assignStaff(currentAccountId(), eventId, request);
    return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(staff));
  }

  /** Removes the assignment; the member keeps the organization role. */
  @DeleteMapping("/{memberId}")
  public ResponseEntity<ApiResponse<RemoveEventStaffResponse>> removeStaff(
      @PathVariable UUID eventId, @PathVariable UUID memberId) {
    return ResponseEntity.ok(
        ApiResponse.success(eventStaffService.removeStaff(currentAccountId(), eventId, memberId)));
  }

  private UUID currentAccountId() {
    return UserContextHolder.require().getUserId();
  }
}
