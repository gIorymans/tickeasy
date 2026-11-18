package com.tickeasy.booking.controller;

import com.tickeasy.booking.event.producer.FakeEventApprovedProducer;
import com.tickeasy.booking.model.dto.catalog.EventApprovedPayload;
import com.tickeasy.booking.model.dto.catalog.FakeEventApprovedResponse;
import com.tickeasy.common.dto.ApiResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Dev-only trigger of a fake {@code EVENT_APPROVED}. Exists only in the dev and local profiles and
 * is not routed by the Gateway, so it is reachable on the Booking port alone.
 */
@RestController
@Profile({"dev", "local"})
@RequestMapping("/api/v1/internal/dev/event-approvals")
@RequiredArgsConstructor
public class DevEventApprovalController {

  private final FakeEventApprovedProducer fakeEventApprovedProducer;

  /** Writes the snapshot to the outbox; the relay publishes it to event-lifecycle-events. */
  @PostMapping
  public ApiResponse<FakeEventApprovedResponse> publish(
      @Valid @RequestBody EventApprovedPayload payload) {
    return ApiResponse.success(fakeEventApprovedProducer.publish(payload), "EVENT_APPROVED queued");
  }
}
