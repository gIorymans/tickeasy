package com.tickeasy.notification.event.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.InboxService;
import com.tickeasy.notification.model.entity.InAppNotification;
import com.tickeasy.notification.model.entity.Notification;
import com.tickeasy.notification.service.InAppNotificationService;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * Consumes Catalog event lifecycle events. {@code EVENT_CONTENT_REMOVED} tells the people who
 * answer for the event (its creator and submitter) which content an administrator removed and why,
 * with a link to the event information tab where they can replace it.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class EventLifecycleConsumer {

  public static final String EVENT_TYPE_CONTENT_REMOVED = "EVENT_CONTENT_REMOVED";

  private static final String CONSUMER_NAME = "notification.event-lifecycle";
  private static final int SUPPORTED_VERSION = 1;
  private static final Map<String, String> FIELD_LABELS =
      Map.of(
          "bannerUrl", "ảnh banner",
          "description", "mô tả",
          "rules", "quy định tham gia",
          "faqs", "câu hỏi thường gặp");

  private final ObjectMapper objectMapper;
  private final InboxService inboxService;
  private final InAppNotificationService inAppNotificationService;

  @KafkaListener(
      topics = KafkaTopics.EVENT_LIFECYCLE_TOPIC,
      groupId = "${spring.kafka.consumer.group-id:notification-service}")
  public void onEventLifecycle(String message) throws JsonProcessingException {
    EventEnvelope envelope = objectMapper.readValue(message, EventEnvelope.class);
    if (!EVENT_TYPE_CONTENT_REMOVED.equals(envelope.eventType())) {
      return;
    }
    if (envelope.eventVersion() != SUPPORTED_VERSION) {
      throw new IllegalArgumentException(
          "Unsupported EVENT_CONTENT_REMOVED version " + envelope.eventVersion());
    }
    if (envelope.payload() == null || envelope.payload().isNull()) {
      throw new IllegalArgumentException("EVENT_CONTENT_REMOVED has no payload");
    }
    inboxService.processOnce(CONSUMER_NAME, envelope, this::handleContentRemoved);
  }

  private void handleContentRemoved(EventEnvelope envelope) {
    JsonNode payload = envelope.payload();
    UUID eventId = UUID.fromString(payload.path("eventId").asText());
    String eventName = payload.path("eventName").asText("");
    String reason = payload.path("reason").asText("");
    List<String> fields = new ArrayList<>();
    payload.path("removedFields").forEach(field -> fields.add(label(field.asText())));

    String title = "Nội dung sự kiện đã bị gỡ";
    String body =
        "Quản trị viên đã gỡ "
            + String.join(", ", fields)
            + (eventName.isBlank() ? "" : " của sự kiện \"" + eventName + "\"")
            + (reason.isBlank() ? "." : ". Lý do: " + reason + ".")
            + " Vui lòng cập nhật lại nội dung phù hợp.";
    String link = "/org/events/" + eventId + "/info";

    log.info("Processing EVENT_CONTENT_REMOVED, event_id: {}", envelope.eventId());
    payload
        .path("recipientAccountIds")
        .forEach(
            id ->
                inAppNotificationService.publish(
                    UUID.fromString(id.asText()),
                    InAppNotification.Type.EVENT,
                    title,
                    body,
                    link,
                    Notification.ReferenceType.EVENT,
                    eventId));
  }

  private static String label(String field) {
    return FIELD_LABELS.getOrDefault(field, field);
  }
}
