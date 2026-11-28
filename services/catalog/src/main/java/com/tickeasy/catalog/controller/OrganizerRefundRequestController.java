package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.refund.CreateRefundRequestRequest;
import com.tickeasy.catalog.model.dto.refund.RefundImpactQuery;
import com.tickeasy.catalog.model.dto.refund.RefundImpactResponse;
import com.tickeasy.catalog.model.dto.refund.RefundRequestListQuery;
import com.tickeasy.catalog.model.dto.refund.RefundRequestResponse;
import com.tickeasy.catalog.service.RefundImpactService;
import com.tickeasy.catalog.service.RefundRequestService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.validation.Patterns;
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

/** Organizer endpoints to estimate, submit and follow 100% refunds of an event or sessions. */
@RestController
@RequestMapping(OrganizerRefundRequestController.BASE_PATH)
@RequiredArgsConstructor
@Validated
public class OrganizerRefundRequestController {

  public static final String BASE_PATH = "/api/v1/organizations/current/events/{eventId}";

  private final RefundImpactService refundImpactService;
  private final RefundRequestService refundRequestService;

  /**
   * Estimates affected tickets, refund amounts, waived platform fee and organizer debt.
   *
   * @return 200, 400 {@code CATALOG_EVENT_ID_INVALID}, {@code CATALOG_SESSION_ID_INVALID} or {@code
   *     CATALOG_REFUND_REQUEST_SCOPE_INVALID}, 404 {@code CATALOG_EVENT_NOT_FOUND} or {@code
   *     CATALOG_REFUND_REQUEST_SESSION_NOT_FOUND}, 409 {@code CATALOG_REFUND_REQUEST_NO_SESSION},
   *     503 {@code CATALOG_FINANCE_CONFIG_UNAVAILABLE} or {@code CATALOG_BOOKING_UNAVAILABLE}
   */
  @GetMapping("/refund-impact")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<RefundImpactResponse>> getRefundImpact(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @Valid RefundImpactQuery query) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            refundImpactService.getRefundImpact(
                actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId), query)));
  }

  /** Refund requests of the event, newest first, optionally filtered by status. */
  @GetMapping("/refund-requests")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<PageResponse<RefundRequestResponse>>> list(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @Valid RefundRequestListQuery query) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            refundRequestService.listForOrganization(
                actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId), query)));
  }

  /**
   * Submits a refund request; only the organization manager may do so.
   *
   * @return 201 with the PENDING_APPROVAL request; 409 {@code
   *     CATALOG_REFUND_REQUEST_SCOPE_CONFLICT} when a session is in another unfinished request, 409
   *     {@code CATALOG_REFUND_REQUEST_SETTLEMENT_PAID_OUT} once a payout succeeded, 503 {@code
   *     CATALOG_ANALYTICS_UNAVAILABLE} when the settlement cannot be checked
   */
  @PostMapping("/refund-requests")
  @RequireRole(UserRole.ORG_MANAGER)
  public ResponseEntity<ApiResponse<RefundRequestResponse>> create(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @Valid @RequestBody CreateRefundRequestRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.status(HttpStatus.CREATED)
        .body(
            ApiResponse.success(
                refundRequestService.create(
                    actor.getOrganizationId(),
                    actor.getUserId(),
                    UUID.fromString(eventId),
                    request)));
  }

  /** One refund request of the event; 404 {@code CATALOG_REFUND_REQUEST_NOT_FOUND} otherwise. */
  @GetMapping("/refund-requests/{refundRequestId}")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<RefundRequestResponse>> getDetail(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_REFUND_REQUEST_ID_INVALID")
          String refundRequestId) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            refundRequestService.getForOrganization(
                actor.getOrganizationId(),
                actor.getUserId(),
                UUID.fromString(eventId),
                UUID.fromString(refundRequestId))));
  }
}
