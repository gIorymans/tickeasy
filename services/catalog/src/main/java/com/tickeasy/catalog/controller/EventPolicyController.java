package com.tickeasy.catalog.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.catalog.model.dto.event.FeePreviewResponse;
import com.tickeasy.catalog.model.dto.event.RefundPolicyResponse;
import com.tickeasy.catalog.model.dto.event.SalesPolicyResponse;
import com.tickeasy.catalog.service.FeePreviewService;
import com.tickeasy.catalog.service.RefundPolicyService;
import com.tickeasy.catalog.service.SalesPolicyService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Sales, refund and fee routes of one event behind the API Gateway. */
@RestController
@RequestMapping("/api/v1/organizations/current/events/{eventId}")
@RequiredArgsConstructor
public class EventPolicyController {
  private final SalesPolicyService salesPolicy;
  private final RefundPolicyService refundPolicy;
  private final FeePreviewService feePreview;

  public record Result<T>(T data) {}

  /** Returns the sales policy of an accessible event. */
  @GetMapping("/sales-policy")
  public Result<SalesPolicyResponse> getSalesPolicy(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId) {
    return new Result<>(salesPolicy.get(org, eventId));
  }

  /** Replaces the sales policy. */
  @PutMapping("/sales-policy")
  public Result<SalesPolicyResponse> putSalesPolicy(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId,
      @RequestBody JsonNode body) {
    return new Result<>(salesPolicy.put(org, eventId, body));
  }

  /** Returns the refund policy of an accessible event. */
  @GetMapping("/refund-policy")
  public Result<RefundPolicyResponse> getRefundPolicy(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId) {
    return new Result<>(refundPolicy.get(org, eventId));
  }

  /** Replaces the refund policy of an unapproved event. */
  @PutMapping("/refund-policy")
  public Result<RefundPolicyResponse> putRefundPolicy(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId,
      @RequestBody JsonNode body) {
    return new Result<>(refundPolicy.put(org, eventId, body));
  }

  /** Returns the estimated fee split per ticket price; organization managers only. */
  @GetMapping("/fee-preview")
  public Result<FeePreviewResponse> getFeePreview(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId) {
    return new Result<>(feePreview.preview(org, eventId));
  }
}
