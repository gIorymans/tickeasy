package com.tickeasy.gateway.controller;

import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.gateway.filter.JwtAuthenticationFilter;
import com.tickeasy.gateway.model.dto.request.UpdateWaitingRoomModeRequest;
import com.tickeasy.gateway.model.dto.response.WaitingRoomSessionResponse;
import com.tickeasy.gateway.service.WaitingRoomService;
import jakarta.validation.Valid;
import java.util.Arrays;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

/** Platform admin control of the waiting room, served by the gateway itself. */
@RestController
@RequestMapping("/api/v1/admin/waiting-room/sessions")
public class WaitingRoomAdminController {

  private final WaitingRoomService waitingRoomService;

  public WaitingRoomAdminController(WaitingRoomService waitingRoomService) {
    this.waitingRoomService = waitingRoomService;
  }

  /**
   * Reads the waiting room of a session: the mode an admin set ({@code AUTO} when none), whether
   * buyers are queued now, the queue length and the firing alerts.
   */
  @GetMapping("/{sessionId}")
  public Mono<ApiResponse<WaitingRoomSessionResponse>> get(
      @RequestHeader(value = JwtAuthenticationFilter.USER_ROLES_HEADER, required = false)
          String roles,
      @PathVariable String sessionId) {
    if (!isPlatformAdmin(roles)) {
      return Mono.error(new BusinessException(ErrorCode.WAITING_ROOM_ADMIN_REQUIRED));
    }
    return waitingRoomService.getSessionState(sessionId).map(ApiResponse::success);
  }

  /**
   * Switches the waiting room of a session on or off, overriding SigNoz alerts, or back to
   * automatic.
   */
  @PostMapping("/{sessionId}/toggle")
  public Mono<ApiResponse<WaitingRoomSessionResponse>> toggle(
      @RequestHeader(JwtAuthenticationFilter.USER_ID_HEADER) String accountId,
      @RequestHeader(value = JwtAuthenticationFilter.USER_ROLES_HEADER, required = false)
          String roles,
      @PathVariable String sessionId,
      @Valid @RequestBody UpdateWaitingRoomModeRequest request) {
    if (!isPlatformAdmin(roles)) {
      return Mono.error(new BusinessException(ErrorCode.WAITING_ROOM_ADMIN_REQUIRED));
    }
    return waitingRoomService
        .updateMode(accountId, sessionId, request.toMode())
        .map(ApiResponse::success);
  }

  private static boolean isPlatformAdmin(String roles) {
    return roles != null
        && Arrays.stream(roles.split(","))
            .map(String::trim)
            .anyMatch(UserRole.PLATFORM_ADMIN.name()::equals);
  }
}
