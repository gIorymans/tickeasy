package com.tickeasy.identity.controller;

import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.identity.model.dto.response.OrganizerContractResponse;
import com.tickeasy.identity.service.OrganizerContractService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/organizer-contracts")
@RequiredArgsConstructor
public class OrganizerContractController {

  private final OrganizerContractService organizerContractService;

  /** Returns the organizer service contract currently open for acceptance. */
  @GetMapping("/current")
  public ResponseEntity<ApiResponse<OrganizerContractResponse>> getCurrentOrganizerContract() {
    return ResponseEntity.ok(ApiResponse.success(organizerContractService.getCurrentContract()));
  }
}
