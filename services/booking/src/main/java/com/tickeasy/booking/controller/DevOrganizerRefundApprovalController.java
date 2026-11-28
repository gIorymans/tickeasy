package com.tickeasy.booking.controller;

import com.tickeasy.booking.event.consumer.RefundRequestEventsConsumer;
import com.tickeasy.booking.model.dto.catalog.OrganizerRefundApprovedPayload;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.common.outbox.OutboxWriter;
import jakarta.validation.Valid;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Profile;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile({"dev", "local"})
@RequestMapping("/api/v1/internal/dev/organizer-refund-approvals")
@RequiredArgsConstructor
public class DevOrganizerRefundApprovalController {

  private final OutboxWriter outboxWriter;

  @PostMapping
  @Transactional
  public ApiResponse<Map<String, Object>> publish(
      @Valid @RequestBody OrganizerRefundApprovedPayload payload) {
    OutboxMessage message =
        OutboxMessage.builder()
            .topic(KafkaTopics.EVENT_LIFECYCLE_TOPIC)
            .aggregateType("REFUND_REQUEST")
            .aggregateId(payload.catalogEventId())
            .eventType(RefundRequestEventsConsumer.EVENT_TYPE_ORGANIZER_REFUND_APPROVED)
            .eventVersion(1)
            .payload(payload)
            .build();
    UUID eventId = outboxWriter.write(message);
    return ApiResponse.success(
        Map.of(
            "eventId",
            eventId,
            "refundRequestId",
            payload.refundRequestId(),
            "topic",
            KafkaTopics.EVENT_LIFECYCLE_TOPIC),
        "ORGANIZER_REFUND_APPROVED queued");
  }
}
