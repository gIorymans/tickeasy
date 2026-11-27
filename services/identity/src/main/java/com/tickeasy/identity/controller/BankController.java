package com.tickeasy.identity.controller;

import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.identity.model.dto.response.BankResponse;
import com.tickeasy.identity.service.BankService;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/banks")
@RequiredArgsConstructor
public class BankController {

  private final BankService bankService;

  /** Lists the banks an organizer can choose for the payout account. */
  @GetMapping
  public ResponseEntity<ApiResponse<List<BankResponse>>> getBanks() {
    return ResponseEntity.ok(ApiResponse.success(bankService.getBanks()));
  }
}
