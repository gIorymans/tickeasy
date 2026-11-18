package com.tickeasy.identity.controller;

import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.identity.model.dto.response.PlatformStaffResponse;
import com.tickeasy.identity.service.PlatformStaffService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Signed-in platform staff member, used by the admin workspace to gate its routes. */
@RestController
@RequestMapping("/api/v1/platform-staff")
@RequiredArgsConstructor
public class PlatformStaffController {

  private final PlatformStaffService platformStaffService;

  /** Profile, platform roles and permissions; 403 IDENTITY_PLATFORM_STAFF_REQUIRED otherwise. */
  @GetMapping("/me")
  public ResponseEntity<ApiResponse<PlatformStaffResponse>> getCurrentStaff() {
    PlatformStaffResponse staff =
        platformStaffService.getCurrentStaff(UserContextHolder.require().getUserId());
    return ResponseEntity.ok(ApiResponse.success(staff));
  }
}
