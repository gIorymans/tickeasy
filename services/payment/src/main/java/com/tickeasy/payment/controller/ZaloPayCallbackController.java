package com.tickeasy.payment.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.payment.model.dto.session.PaymentCallbackResult;
import com.tickeasy.payment.model.entity.PaymentMethod;
import com.tickeasy.payment.model.entity.PaymentTransaction;
import com.tickeasy.payment.service.PaymentResultService;
import java.util.LinkedHashMap;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * ZaloPay payment callback, public through the Gateway. ZaloPay reads only the JSON answer, always
 * with HTTP 200: {@code return_code} 1 accepted (also for a repeat on a transaction already
 * SUCCESS), 2 already handled otherwise, 0 retry later (ZaloPay retries up to 3 times), any other
 * value rejected without retry.
 */
@Slf4j
@RestController
@RequestMapping("/api/v1/payments/webhook/zalopay")
@ConditionalOnProperty(prefix = "tickeasy.payment.zalopay", name = "enabled", havingValue = "true")
@RequiredArgsConstructor
public class ZaloPayCallbackController {

  private final PaymentResultService paymentResultService;

  @PostMapping
  public Map<String, Object> callback(@RequestBody JsonNode payload) {
    PaymentCallbackResult result;
    try {
      result = paymentResultService.handleCallback(PaymentMethod.Provider.ZALOPAY, payload);
    } catch (RuntimeException ex) {
      log.error("Could not handle a ZaloPay callback; ZaloPay will retry", ex);
      return answer(0, "Temporary error, retry later");
    }
    // The reconcile worker often settles the transaction just before the callback lands; ZaloPay
    // treats any code but 1 as unconfirmed and then does not send the buyer back to Tickeasy.
    return switch (result.outcome()) {
      case APPLIED -> answer(1, "success");
      case ALREADY_FINAL ->
          result.transactionStatus() == PaymentTransaction.Status.SUCCESS
              ? answer(1, "success")
              : answer(2, "already handled");
      case SIGNATURE_INVALID -> answer(-1, "mac not equal");
      case TRANSACTION_NOT_FOUND -> answer(-1, "transaction not found");
      case AMOUNT_MISMATCH -> answer(-1, "amount mismatch");
    };
  }

  private static Map<String, Object> answer(int returnCode, String returnMessage) {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("return_code", returnCode);
    body.put("return_message", returnMessage);
    return body;
  }
}
