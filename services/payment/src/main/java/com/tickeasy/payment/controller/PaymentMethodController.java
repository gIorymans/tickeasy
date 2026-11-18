package com.tickeasy.payment.controller;

import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.payment.model.dto.method.PaymentMethodResponse;
import com.tickeasy.payment.service.PaymentMethodService;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Payment methods the signed-in buyer can pick at the payment step. */
@RestController
@RequestMapping("/api/v1/payment-methods")
@RequiredArgsConstructor
public class PaymentMethodController {

  private final PaymentMethodService paymentMethodService;

  /**
   * Enabled payment methods by display order.
   *
   * @return HTTP 200 with the list (empty when none is enabled); 401 without a signed-in user
   */
  @GetMapping
  public ResponseEntity<ApiResponse<List<PaymentMethodResponse>>> list() {
    UserContextHolder.require();
    List<PaymentMethodResponse> methods = paymentMethodService.listActive();
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(ApiResponse.success(methods));
  }
}
