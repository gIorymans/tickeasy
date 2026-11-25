package com.tickeasy.ticketing.controller;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.ticketing.model.dto.CheckinScanBatchRequest;
import com.tickeasy.ticketing.model.dto.CheckinScanBatchResponse;
import com.tickeasy.ticketing.model.dto.CheckinScanRequest;
import com.tickeasy.ticketing.model.dto.CheckinScanResponse;
import com.tickeasy.ticketing.service.CheckinService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Online check-in scan and offline scan batch synchronization endpoints. */
@RestController
@RequiredArgsConstructor
public class CheckinScanController {

  private final CheckinService checkinService;

  /** Evaluates and records a single online check-in scan idempotently by {@code scanId}. */
  @PostMapping("/api/v1/checkin-scans")
  public ResponseEntity<ApiResponse<CheckinScanResponse>> scanOnline(
      @Valid @RequestBody CheckinScanRequest request) {
    UserContext actor = UserContextHolder.require();
    return ResponseEntity.ok(ApiResponse.success(checkinService.scanOnline(actor, request)));
  }

  /** Synchronizes an offline batch of up to 200 scans using First-Scan Wins reconciliation. */
  @PostMapping("/api/v1/checkin-scan-batches")
  public ResponseEntity<ApiResponse<CheckinScanBatchResponse>> syncBatch(
      @Valid @RequestBody CheckinScanBatchRequest request) {
    UserContext actor = UserContextHolder.require();
    return ResponseEntity.ok(ApiResponse.success(checkinService.syncOfflineBatch(actor, request)));
  }
}
