package com.tickeasy.ticketing.controller;

import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.validation.Patterns;
import com.tickeasy.ticketing.model.dto.AttendeeExportResponse;
import com.tickeasy.ticketing.model.dto.CreateAttendeeExportRequest;
import com.tickeasy.ticketing.service.AttendeeExportService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/organizations/current/events/{eventId}/attendee-exports")
@RequiredArgsConstructor
@Validated
public class AttendeeExportController {

  private final AttendeeExportService attendeeExportService;

  @PostMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<AttendeeExportResponse>> createExport(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String eventId,
      @Valid @RequestBody(required = false) CreateAttendeeExportRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    AttendeeExportResponse created =
        attendeeExportService.createExport(
            actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId), request);
    ApiResponse<AttendeeExportResponse> body =
        ApiResponse.<AttendeeExportResponse>builder()
            .success(true)
            .status(HttpStatus.ACCEPTED.value())
            .code("SUCCESS")
            .message("Export job accepted")
            .data(created)
            .build();
    return ResponseEntity.accepted().body(body);
  }

  @GetMapping("/{exportId}")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<AttendeeExportResponse>> getExport(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String eventId,
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
          String exportId) {
    UserContext actor = UserContextHolder.requireOrganization();
    AttendeeExportResponse response =
        attendeeExportService.getExport(
            actor.getOrganizationId(),
            actor.getUserId(),
            UUID.fromString(eventId),
            UUID.fromString(exportId));
    return ResponseEntity.ok(ApiResponse.success(response));
  }
}
