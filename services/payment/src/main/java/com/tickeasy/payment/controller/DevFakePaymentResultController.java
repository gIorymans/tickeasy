package com.tickeasy.payment.controller;

import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.payment.model.dto.dev.FakePaymentResultRequest;
import com.tickeasy.payment.model.dto.dev.FakePaymentResultResponse;
import com.tickeasy.payment.service.impl.FakePaymentResultService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Dev-only stand-in for a gateway callback: makes the fake provider report a result for one
 * FAKE_PROVIDER transaction. Exists only in the dev and local profiles and is not routed by the
 * Gateway, so it is reachable on the Payment port alone.
 */
@RestController
@Profile({"dev", "local"})
@RequestMapping("/api/v1/internal/dev/fake-provider/payment-results")
@RequiredArgsConstructor
public class DevFakePaymentResultController {

  private final FakePaymentResultService fakePaymentResultService;

  /**
   * Runs the callback through signature check, PENDING-only transition, payment_webhooks log and
   * outbox; a forged signature answers 400 PAYMENT_CALLBACK_SIGNATURE_INVALID.
   */
  @PostMapping
  public ResponseEntity<ApiResponse<FakePaymentResultResponse>> simulate(
      @Valid @RequestBody FakePaymentResultRequest request) {
    FakePaymentResultResponse response = fakePaymentResultService.simulate(request);
    return ResponseEntity.ok(ApiResponse.success(response, "Fake payment result handled"));
  }
}
